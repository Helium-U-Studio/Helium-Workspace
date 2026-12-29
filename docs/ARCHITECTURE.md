# Architecture (as of 2.5.0-alpha.3)

Helium Workspace is a Tauri 2 app: a Rust process that owns files, sound, the tray and the
network, and one web page (WebView2 on Windows, WebKit on macOS/Linux) that owns the interface.

## Components

```mermaid
flowchart LR
  subgraph Web["Web page (web/)"]
    APP["app.js (built from web/src/*.js)"]
    REC[recurrence.js]
    ICS[ics.js]
    BR[bridge.js]
    RM["remind.js: reminder times"]
    EX["export.js: CSV"]
    CA["calc.js: calculator maths"]
    SR["srs.js: flashcard scheduling"]
    APP --> REC & ICS & RM & EX & CA & SR
    APP --> BR
  end
  subgraph Rust["Rust process (src-tauri/src)"]
    MAIN["main.rs: windows, tray, commands"]
    ST["storage.rs: load, migrate, save"]
    LIB["library.rs: files, text, search"]
    AU["audio.rs: music thread"]
    SY["synth.rs: generated stations"]
    HP["hangprobe.rs: freeze diagnostics"]
    SE["search.rs: indexer thread, queries"]
    BK["backup.rs: copies, restore, zip export"]
    ON["online.rs: literature search, downloads"]
    MAIN --> ST & LIB & AU & HP & SE & BK & ON
    ON --> LIB
    BK --> ST
    SE --> LIB
    AU --> SY
  end
  BR -- "invoke (IPC)" --> MAIN
  MAIN -- "events: music-state, music-error, open-settings" --> BR
  ST --> F1[("calendar-data.json")]
  SE --> F4[("index.sqlite (derived)")]
  BK --> F5[("backups/")]
  LIB --> F2[("library/ + library/.text/")]
  MAIN --> F3[("media/, music/")]
  MAIN -. "HTTPS, weather, opt-in" .-> OM[Open-Meteo]
  ON -. "HTTPS, opt-in" .-> LS["Europe PMC, arXiv, Gutendex, file hosts"]
  APP -. "iframes, when played" .-> YT[YouTube / Spotify]
```

## Module responsibilities

| Module | Owns | Must not |
|---|---|---|
| `storage.rs` | data file format, schema version, migration, atomic save, recovery | know about windows or UI |
| `library.rs` | library folder, text extraction (text, Word, EPUB), search | touch the data file |
| `audio.rs` | the sound device and the one music thread | block the window thread |
| `synth.rs` | sample generation; pure, no I/O | allocate per sample |
| `hangprobe.rs` | Windows-only stack snapshot of the window thread | run unless the window is frozen |
| `search.rs` | the full-text index (`index.sqlite`), its one writer thread, queries | be treated as a source of truth |
| `office.rs` | the .docx, .pptx and .xlsx files of Office (3.7.3, decision 075): size checks, saving in one step with a check that nobody else wrote the file, the original of a foreign file, files given with "Open with", the fonts for a PDF | open an editor or know what is in a document |
| `books.rs` | free books (3.7.0): one page of results from one collection, reduced to the same shape as `online.rs`; five of them itself | ask while the online library is off (the page does not call it); download: that is `online.rs` |
| `bookmore.rs` | six more collections (3.7.2, decision 074): three with files, three only to read on their page (`access: "online"`, no file) | give a file link unless its licence or its library lets anyone keep it |
| `online.rs` | the online library: one search per source, replies reduced to one result shape with an access label, downloads checked and saved through `library.rs` | run unless the page asks; send anything but the search words; pass a non-https address on |
| `player.rs` | the separate YouTube player process: claiming the start request, the local token-checked connection, the player window | let anything but YouTube's embed address load, or listen beyond 127.0.0.1 |
| `stt.rs` | offline speech-to-text: finds the model, the checked one-time download, whisper.cpp jobs with a stop flag, the CPU check (docs/SPEECH.md) | keep the model loaded between jobs |
| `boxes.rs` | 3.8: the keys of locks for one thing (decision 077): make, open, seal, change the password; sealing, renaming and freeing their files; reading and writing backups with something taken out | give a key or a password to the page, or write one down |
| `narrator.rs` | 3.8: the narrator's voices (decision 080): finds a line in the pack of a voice, turns it into a WAV | make speech, or decide when something is said |
| `phone.rs` | 3.8: an iPhone's screen (decision 078): starts the AirPlay program you installed, receives its picture on 127.0.0.1, puts it together, hands it to the page | listen on the network, download the program, or start any other |
| `vault.rs` | the open vault: its key, its list, copies open elsewhere, auto-lock; locked files (docs/VAULT.md) | let a key or password reach the page; take a path from the page |
| `vaultdir.rs` | 3.4: the `.hwvault` file format and the vault's folder; every write read back before it counts | hold a password or remember anything |
| `vaultold.rs` | 3.4: reads the vault's storage before 3.4 and moves it over | write that format, or delete it unasked |
| `system.rs` | 3.4: Wi-Fi, Bluetooth, sound, microphone, brightness, battery, keep awake (decision 055) | poll, ask for administrator rights, or be reachable by an assistant |
| `reader.rs` | the reader window for "View in Library": http(s) only, links kept inside, downloads into the Library or Downloads | give the pages in it any capability |
| `watch.rs` | 2.8 Watch tabs: child webviews inside the main window (feature `watch`, Tauri `unstable`), https only, new windows kept in the tab, downloads refused, own profile folder `watch-profile`, the T/Esc/F11 signal host, Windows fullscreen and permission hooks, clearing the profile | give the pages in it any capability, keep handles of its own (Tauri owns the webviews; they are found by label), or run before a tab is opened |
| `watch_spike.rs` | compile-only spike of the API `watch.rs` uses (feature `watch-spike`) | be called, or be in a release build |
| `seqid.rs` | Sequence ID's NCBI calls: BLAST submit, status and JSON2 results (each hit's HSP places, total score and union cover; the alignment text to `seqid-cache/`), E-utilities taxonomy; NCBI's pacing rules (10 s between requests, 60 s between checks of one search) | score anything (that is web/seqid.js) |
| `mail.rs` | Gmail alerts: IMAP over TLS (read-only `EXAMINE`, `BODY.PEEK` headers), MIME header decoding, the app password in Windows Credential Manager | write the password to the data file or a log, or mark mail as read |
| `projects.rs` | 2.8b project folders: the list in `projects.json` (only written here, atomically), checking a path the page sends (project id + relative path; no `..`, no full path, canonical and still inside the folder) | accept a full path from the page, follow a link out of the folder, or touch the folder's files |
| `devlinks.rs` | 2.8b: finding VS Code and GitHub Desktop (registry link entries, standard folders), their argument lists (`--goto file:line`, `--cli-open=`, `--cli-clone=`), starting them without a shell, the not-installed answer | run a shell, `.cmd` or `.bat`, take a program path from the page, or pass an argument that could be read as an option |
| `importfolder.rs` | 2.8c reading a folder of Markdown notes: name-ordered walk, dot folders and links skipped, limits (2,000 notes, 2 MB each, 64 MB) | follow a link, leave the picked folder, or write anything |
| `todoscan.rs` | 2.8b TODO and FIXME lines in a project: name-ordered walk, whole-word markers, limits (2,000 files, 500 lines, 512 KB a file, 64 MB in all), `.git` / `node_modules` / `target` skipped | follow a link, read a binary file, or run past its limits |
| `ghactions.rs` | 2.8b latest run of one GitHub Actions workflow (one GET, API version 2022-11-28), checking owner/repo/workflow/branch, the optional token in Credential Manager | send the token anywhere but api.github.com or to the page, start/cancel/re-run a workflow, or poll in the background |
| `gitstatus.rs` | 2.8b read-only git status through `git2` (libgit2): branch, ahead/behind, file counts, last commit (decision 027) | fetch, push, write to a repository, touch credentials, or open a repository above the project folder |
| `launcher.rs` | scanning for programs (Start Menu and desktops on Windows, Applications on macOS), icons as PNG data URLs, the allow-list `launcher-allowed.json`, starting a program | start anything not on the allow-list, pass arguments, or use a shell |
| `backup.rs` | `backups/` folder, schedule, restore and import, full zip export | run without `save_lock` held |
| `lock.rs` | the workspace lock (2.7): `lock.json`, the workspace key (process-wide, wiped on lock), sealing the data file, backups and Library text, the readable reminder list | let the key or password reach the page; write a readable copy of sealed data |
| `share.rs` | `.helium-enc` share files: sealing and opening with their own password | read or write files (the page does, through `save_file` / `import_share`) |
| `ytlist.rs` | reading a whole YouTube playlist in a hidden in-app YouTube page (`ytlist.js` injected), one read at a time, 120 s limit, 5,000 songs | load anything but YouTube, or keep the window afterwards |
| `toast_id.rs` | Windows: registering Helium's app id and icon (HKCU) so notifications show when run from the zip | fail the start-up (errors are only logged) |
| `web/games3.js` | X and O (minimax), Pig and dice, Klondike, Snap, Hearts (passing, legality, scoring, the computer's play) and the flashcard quiz; pure | touch the page or keep timers |
| `web/chess.js` | Chess rules (moves, SAN, FEN, PGN, the end of a game) and the computer player (alpha-beta with quiescence, square tables, time limit); pure. The same file is the Web Worker the Chess pane starts (one at most, ended when the tab is left or the Widgets panel closes) | touch the page, or read the clock or randomness except as passed in |
| `web/seqformats.js` | sequence files in every common format: FASTA (and PIR), FASTQ, GenBank, EMBL, Clustal, Stockholm, NEXUS, PHYLIP, GFF3, SAM, tab-separated, bare letters; AB1 and SCF traces and SnapGene files from bytes; quality statistics and trimming. Gzip is recognised for the page to unpack (DecompressionStream). Pure; checked against Biopython's readings of the same files | touch the page or decide what a sequence is for |
| `web/lab.js` | sequence tools (clean, reverse complement, translate, ORFs, Tm), C1V1, serial dilutions, molarity, CFU/mL, the identification key; pure | touch the page |
| `web/habits.js` | habit days, streaks, best runs, the 30-day rate; pure, dates as strings | read the clock |
| `main.rs` | Tauri setup, commands, tray, weather requests, watchdog | hold long locks |
| `web/src/*.js` | all interface state and drawing | read or write files directly |
| `web/arcade.js` | 3.8: Bricks, Rocks, Rally and Climb: state, one step by the time that passed, what happened; pure | draw, or read a clock |
| `web/games4.js` | 3.8: Draughts, Reversi (with the computer's choice, also as a worker) and Picture logic (makes only pictures its lines can solve); pure | touch the page |
| `web/boxes.js` | 3.8: what belongs to a locked thing; taking it out of the data and putting it back; its files; the times of its reminders; pure | know a key |
| `web/narrator.js` | 3.8: the narrator's lines, voices, quiet times and which line comes next; pure | `whyNot`, `pick`, `remember` |
| `web/phone.js` | 3.8: a message of `phone.rs`, the pieces of an H.264 picture, the codec's name, a clock that does not run over; pure | decode |
| `web/remind.js` | reminder dates: next/previous occurrence, reading typed text; pure | touch the page or the clock |
| `web/export.js` | CSV cells and rows; pure | touch the page |
| `web/calc.js` | calculator: tokens, recursive-descent evaluation, number formatting; pure | use `eval` or `Function` |
| `web/nlevent.js` | 2.8c events in words: end times (ranges, durations, ranges of days, all day) on top of the reminder parser's dates, times and repeats; pure | guess a day or time that was not written |
| `web/meeting.js` | 2.8c meeting planner: one day's hour slots on this computer's clock and their wall-clock time in other zones (Intl), working-hour marks, skipped hours; pure | fetch time-zone data |
| `web/review.js` | 2.8c year in review: counts for one year from plain data; pure | read files or the network |
| `web/speak.js` | 2.8c read aloud: text into sentence-sized pieces; pure | speak (65-read-aloud.js does, with local voices only; on Windows the sound itself comes from `aloud.rs`, 3.7.1) |
| `web/importers.js` | 2.8c Trello board exports and Markdown (front matter, wiki links, tables, task lists) into plain records and HTML; pure | add anything (the page previews, then adds), or keep any HTML attribute but `href` on links it made |
| `web/graph.js` | 2.8c graph of Library links: nodes, edges, filters, cap, and a seeded spring layout run in resumable steps; pure | animate (it settles once) |
| `web/ambient.js` | 2.8c ambient sounds: seeded noise and burst buffers, the sound list, the saved mix; pure | play (68-ambient.js does, with Web Audio) |
| `web/plfind.js` | "Find in this playlist": folds titles and the search (case, accents, ß, spaces) and filters rows, keeping their positions and order, with a cap; pure | fetch anything (it works on titles the player panel already holds) |
| `web/srs.js` | flashcard scheduling (SM-2), due-day arithmetic; pure | read the clock (the caller passes today's date) |
| `web/refs.js` | citation text (RIS, BibTeX), `#lib:` links and backlinks; pure | touch the page or the disk |
| `web/games2.js` | Sudoku (unique-solution generator), Blocks, Four in a row (alpha-beta, 5 moves deep), Words, Spot it rules; pure | touch the page or keep timers |
| `web/games.js` | Minesweeper, Snake and Pairs rules; pure, randomness passed in | touch the page or keep timers |
| `web/sheet.js` | sheet cell references, the formula parser and evaluator, CSV and FASTA reading, chart data and axis ticks; pure | use `eval` or `Function` |
| `web/recurrence.js` | occurrences of events, including clock time in a zone to a real moment; pure | keep state other than cached `Intl` formatters (one per zone name seen) |

## Threads and ownership

| Thread | Owns | Talks to others by |
|---|---|---|
| Window (main) | windows, tray, event loop | Tauri commands and events |
| Tauri async pool | every command (`#[tauri::command]` async or `(async)`) | return values |
| `music` | `Engine`: sound device, players | `mpsc::Sender<Cmd>` in; Tauri events out |
| Audio callback (cpal) | the mixer | pulls samples from `StationSource` |
| `watchdog` | nothing; pings the window thread every 250 ms | writes `hang.log` |
| `search-index` | the only write connection to `index.sqlite` | woken by a bounded channel (capacity 1); reads the newest snapshot from a one-slot mutex |

Shared state is `AppState`: atomics, plus four mutexes (`save_lock`, `login_item`, `load_note`,
`backup_checked`). Lock order where two are held: `save_lock`, then `backup_checked` (in
`save_data` only); nothing takes them the other way round. `save_lock` is held around
`storage::save`, every backup, every restore and the zip export, so none of them sees a
half-replaced data file. The search snapshot slot has its own mutex inside `search.rs`, taken
for a pointer swap only and never while another lock is wanted.

Search queries run on the Tauri async pool with their own read-only SQLite connection; WAL mode
lets them run while the indexer writes. Dropping `Search` closes the channel and ends the
indexer thread; at app exit the process ends with it, and SQLite rolls back an interrupted
index write on the next open. No `Rc`/`Arc` cycles exist: `Arc` is used for stop flags, counters,
and the search snapshot slot shared by `Search` and its thread (neither points back at the other).

## Loading and saving

```mermaid
sequenceDiagram
  participant P as Page
  participant C as load_data / save_data
  participant S as storage.rs
  participant D as Disk
  P->>C: load_data
  C->>S: load(dir)
  S->>D: read calendar-data.json
  alt unreadable
    S->>D: rename to calendar-data.corrupt-<ms>.json
    S->>D: read calendar-data.json.bak
  end
  S->>S: migrate to schema 7
  opt migrated
    S->>D: write calendar-data.v<N>.backup.json (once)
  end
  S-->>C: data, note, read_only
  C-->>P: data
  P->>C: data_status
  C-->>P: note, readOnly
  Note over P: 120 ms after the last change
  Note over P: one write in flight at a time, a change during it asks for one more write with the newest data
  P->>C: save_data(data)
  C->>S: save (under save_lock)
  S->>D: write .tmp, fsync, copy current to .bak, rename .tmp
  C->>C: scheduled backup if due (checked at most every 10 min)
  C->>C: search.submit(data): newest snapshot replaces any waiting one
```

```mermaid
stateDiagram-v2
  [*] --> Reading
  Reading --> Empty: no file, no backup
  Reading --> Loaded: file parses
  Reading --> Recovered: file damaged, backup parses
  Reading --> Empty: file damaged, no backup
  Loaded --> Migrated: schema older than 7
  Loaded --> ReadOnly: schema newer than 7
  Loaded --> Ready
  Migrated --> Ready
  Recovered --> Ready
  Empty --> Ready
  ReadOnly --> [*]: page shows the message and never saves
```

## Search (Ctrl/Cmd + K)

```mermaid
sequenceDiagram
  participant U as User
  participant P as Palette (21-palette.js)
  participant C as search_query
  participant X as search-index thread
  participant D as index.sqlite
  Note over X,D: on start: open, quick_check, schema check, rebuild if any fails
  P->>C: save_data(data)
  C->>X: submit(data) (try_send, never blocks)
  X->>D: one transaction: upsert changed hashes, delete missing ids
  U->>P: Ctrl+K, types "mito"
  P->>C: search_query("mito", 30) after 80 ms quiet
  alt status ready
    C->>D: read-only connection, FTS5 MATCH '"mito"*', bm25 order
    D-->>C: kind, id, title, snippet
    C-->>P: results
  else indexing or unavailable
    C-->>P: status only
    P->>P: match titles in memory
  end
  U->>P: Enter
  P->>P: open the item, or "no longer there" if it was deleted
```

```mermaid
stateDiagram-v2
  [*] --> Opening
  Opening --> Ready: file sound, index schema matches
  Opening --> Rebuilding: missing, damaged or other schema (file replaced)
  Opening --> Unavailable: cannot create the file
  Rebuilding --> Ready: first sync done
  Rebuilding --> Unavailable: sync failed
  Ready --> Ready: sync after each save (a failed sync keeps the old index)
  Unavailable --> Opening: next app start
```

```mermaid
erDiagram
  ITEM {
    int rowid PK
    text kind "event, task, card, reminder, note, life, library, flash"
    text id "unique with kind"
    text title
    int hash "FNV-1a of the indexed text; unchanged rows are skipped"
  }
  ITEM_FTS {
    int rowid PK "same as ITEM.rowid"
    text title "weight 8"
    text body "weight 1; at most 2 MB per item"
    text tags "weight 4"
  }
  META {
    text key PK "schema"
    text value
  }
  ITEM ||--|| ITEM_FTS : rowid
```

The page sends no list of changed ids. The indexer gets the whole saved document and diffs it
against the stored hashes itself (13 ms for 10,000 unchanged items in a release build), which
keeps the page free of bookkeeping and makes undo, restore and import work with no extra code
(decision 005). Queries are built from quoted words, so typed text can never be FTS syntax.

## Reminders

Standalone reminders are scheduled by the page, like event reminders and alarms: nothing is
handed to the operating system (decision 003), so they fire while the app is open or in the tray.

```mermaid
stateDiagram-v2
  [*] --> Waiting: added (last = now)
  Waiting --> Fired: an occurrence falls in (last, now]
  Fired --> Waiting: repeating (last = that occurrence)
  Fired --> Done: one-off, or no later occurrence
  Fired --> Snoozed: Snooze on the card
  Snoozed --> Fired: snoozeUntil reached
  Done --> Waiting: edited to a later time
  Done --> [*]: cleared, or pruned beyond the newest 100 finished
```

```mermaid
sequenceDiagram
  participant T as 5 s timer (22-remind.js)
  participant M as remind.js
  participant S as state.reminders
  participant N as notify (Rust) and #alerts card
  T->>M: due(reminder, last, now)
  M-->>T: latest occurrence in (last, now], or none
  T->>S: last = occurrence, done if one-off, save
  alt more than 2 min late (app closed or asleep)
    T->>N: "Missed reminder", with the time it was due
  else
    T->>N: "Reminder"
  end
```

`last` is saved, so occurrences that passed while the app was closed are found at the next
start; several missed occurrences of one reminder show as one card. Undo never lowers `last`,
so undoing something else cannot make a reminder fire twice.

## Drawing on the notes space

```mermaid
flowchart LR
  subgraph Wall[".notes-wall (rebuilt by renderNotes)"]
    BAR[".ink-bar: tools, sizes, colours"]
    CATCH[".ink-catch: takes the pointer while a tool is picked"]
    FMT[".note-format: text style bar"]
    subgraph Space[".notes-space (pan and zoom transform)"]
      INK["svg.ink: one path per stroke"]
      NOTES[".note elements"]
      LINKS["svg.links"]
    end
  end
  BAR -- setInkTool --> CATCH
  CATCH -- "pointer -> toSpace()" --> STATE["state.strokes"]
  STATE -- save --> DISK[("calendar-data.json")]
  STATE -- paintInk --> INK
```

```mermaid
stateDiagram-v2
  [*] --> Selecting: arrow tool (ink-catch hidden; the space behaves as before)
  Selecting --> Ready: a drawing tool or the eraser is picked
  Ready --> Selecting: Esc or the arrow tool
  Ready --> Drawing: left button down (not with Space held)
  Drawing --> Ready: button up, stroke pushed and saved
  Drawing --> Ready: shape smaller than 3 px, discarded
  Ready --> Erasing: eraser, button down
  Erasing --> Ready: button up, one undo step for everything erased
  Ready --> Panning: middle button, or Space + drag (handled by the wall)
  Panning --> Ready
```

Ownership: `state.strokes` owns the data. The SVG paths are a drawing of it and are rebuilt
with the wall; the listeners for one drag are added on button down and removed on button up or
cancel. `ink` (tool, colour, size) is session state and is not saved. Limits: 4,000 strokes,
3,000 points per stroke, and a new point only after the pointer moves 2 screen pixels.

Card attachments reuse the media folder and commands the notes space already had. The editor
creates `<video>` and `<audio>` players only while it is open and unloads them on close; the
board view shows pictures only. The media clean-up at start keeps every file named by a note
or by any item's `attach` list.

## Written documents, bookcases and voice notes

A document written in the app is a Library item whose text is in the data file (`written`,
`html`) instead of in `library/`. It goes through the same sanitiser as every other rich text.
The search indexer takes its text from `html`; file items still get theirs from `library/.text/`.

```mermaid
erDiagram
  LIBRARY ||--o{ ITEM : items
  LIBRARY ||--o{ BOOKCASE : cases
  BOOKCASE }o--o{ SHELF : "shelves (by name; a shelf is in at most one)"
  ITEM }o--|| SHELF : "shelf (by name)"
  ITEM {
    text id PK
    text file "empty for a written document"
    bool written
    text html "written documents only"
    text shelf
  }
  BOOKCASE {
    text id PK
    text name
  }
```

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Asking: Voice / Record pressed (getUserMedia)
  Asking --> Idle: refused, no microphone, or no recorder (message shown)
  Asking --> Recording: stream granted, MediaRecorder started (1 s chunks)
  Recording --> Saving: Stop and save, or the 30 minute limit
  Recording --> Idle: Discard, or recorder error (tracks stopped, chunks dropped)
  Saving --> Idle: tracks stopped, file written to media/ by media_save, clip placed
```

Ownership: one recording at a time, held in `voice` (recorder, stream, chunks, timer). Every
way out of Recording stops the stream's tracks (which releases the microphone) and clears the
timer. Chunks are held in memory until saved: about 1 MB for each 5 minutes of Opus speech.
Players for Life Note clips are unloaded before the view is rebuilt.

## Flashcards and the focus timer

```mermaid
stateDiagram-v2
  [*] --> New: card added (due today, ease 2.5)
  New --> Learning: Good (1 day) or Easy (4 days)
  Learning --> Review: second pass (Hard 3, Good 6, Easy 8 days)
  Review --> Review: Hard x1.2, Good x ease, Easy x ease x 1.3
  New --> New: Again
  Learning --> New: Again (lapse counted, ease -0.2)
  Review --> New: Again (lapse counted, ease -0.2)
```

A study session is a queue of the card ids due today, held in `flashUI.study`. Each answer
writes the card's new fields from `Srs.review` and saves; Again puts the id back at the end of
the queue. The ease never goes below 1.3 and an interval never passes 3,650 days.

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Work: Start focus (endsAt = now + focus length)
  Work --> WorkPaused: Pause (left = endsAt - now)
  WorkPaused --> Work: Resume (endsAt = now + left)
  Work --> Break: time reached: log the session, credit the task, notify
  Work --> Break: Skip to break (nothing logged)
  Break --> Idle: time reached (notify), or Skip break
  Work --> Idle: Reset
  Break --> Idle: Reset
```

The focus timer stores end times, so it needs no running counter: a one-second check compares
the clock with `endsAt`. The state is saved in `settings.focus`, so a session survives closing
the window, and one that ran out while the app was closed is completed at the next start.

## Online library

```mermaid
sequenceDiagram
  participant P as Page (28-online-library.js)
  participant C as online_search / online_download
  participant O as online.rs
  participant S as Europe PMC / arXiv / Gutendex
  participant L as library.rs
  Note over P: nothing below happens unless settings.onlineLibrary is on
  P->>C: online_search(source, words, newest) for each ticked source, in parallel
  C->>O: search
  O->>O: wait out the source's minimum gap (arXiv 3 s)
  O->>S: one GET, 20 results, 20 s timeout
  alt reply read
    O->>O: parse to { title, authors, …, access, fileUrl, pageUrl }, https links only
    O-->>P: items
  else offline, error code, unreadable
    O-->>P: plain message for that source (the other sources still answer)
  end
  P->>P: keep known fields as text, filter by access, draw
  P->>C: online_download(fileUrl, ext, title)
  C->>O: download
  O->>S: GET the file (200 MB cap)
  O->>O: first bytes must match the kind (PDF, EPUB, text)
  O->>L: save_bytes, text extracted for search
  O-->>P: { file, ext, size }
  P->>P: add Library item with origin, save
```

```mermaid
stateDiagram-v2
  [*] --> Off: default
  Off --> On: Turn on (Library › Online, or Settings › Online)
  On --> Off: Turn off (cached topics stay; nothing more is fetched)
  state On {
    [*] --> Fresh
    Fresh --> Stale: 6 hours pass
    Stale --> Fetching: page opened on the topic, or the 20 minute background pass (one topic per pass)
    Fetching --> Fresh: at least one source answered
    Fetching --> Stale: every source failed (the old copy stays on screen)
  }
```

Access rules: Europe PMC links carry `availabilityCode` (OA or F = free, S = subscription) and
`documentStyle`; a free PDF link makes `download`, another free link `online`, any other link
or a DOI `paid`, nothing `listing`. arXiv items with a PDF link are `download`. Gutenberg items
are `download` when not marked in copyright and an EPUB or text file exists (decision 006).

The terminal launcher (`open_terminal`) spawns PowerShell by its full system path with a fixed
command line and waits for the launcher on a short-lived thread. No text from the page or the
data file reaches a shell.

### Free books (3.7.0, decisions 068 and 074)
`28c-books.js` is the page (`bookUI` holds what was asked and found; nothing of it is saved), `books.rs` asks, and for the six of 3.7.2 `bookmore.rs`. Results go through `litClean`
like those of papers, downloads through the one Downloads list, so a book in the Library is an ordinary item with an `origin`.

```mermaid
sequenceDiagram
  participant P as 28c-books.js
  participant B as books.rs, bookmore.rs (async pool)
  participant S as eleven collections
  participant D as 28b-downloads.js / online.rs
  P->>B: online_books(source, words or subject, page), once for each collection
  B->>S: one request each, at least 400 ms apart for the same one
  alt it answers
    S-->>B: JSON or a feed
    B-->>P: items (with a file, or only a page), more?
    P->>P: put up at once, the same book twice becomes one, and one with a file wins
  else no answer, an error, or no internet
    B-->>P: a sentence
    P->>P: shown by the collection's name, the others go on
  end
  alt it has a file
    P->>D: Download (link, second links)
    D->>D: checked to be a real PDF, EPUB or text, then into the Library
  else only to read online
    P->>P: its page opens in Library › Browser
  end
```

A newer question raises `bookUI.seq`; answers to an older one are dropped.

## YouTube playlist control

The page never loads YouTube's script (the content policy forbids remote code). It talks to the
embedded player with window messages, which is the same channel YouTube's own script uses.

```mermaid
sequenceDiagram
  participant P as Page (16-online-music.js)
  participant F as YouTube player frame (youtube-nocookie.com)
  participant R as online.rs (youtube_titles)
  participant Y as youtube.com/oembed
  P->>F: frame opens with enablejsapi=1, listType=playlist, list=ID
  P->>F: {"event":"listening"} until the frame answers
  F-->>P: infoDelivery {playlist, playlistIndex, playerState, currentTime, duration}
  Note over P: accepted only if event.source is the frame and the origin is YouTube's
  P->>F: setLoop / setShuffle from the saved choices
  P->>R: youtube_titles(ids not yet named, at most 60)
  R->>Y: one small request per song (https, 120 ms apart)
  alt offline or refused
    R-->>P: what it got so far, the list shows "Song N" until each one plays
  else
    R-->>P: {id: title}
  end
  P->>F: playVideoAt(n) / nextVideo / previousVideo / pauseVideo / seekTo(0)
```

Playlists over 200 songs: the player is given at most 200 at a time, so "Later songs" (and the
end of song 200) opens a new player frame with `index=<start>`; `yt.base` holds that start. If
the new frame reports the same first song, the page reports it and stops offering (kept in a
set for the session, one entry per saved link). Volume is `setVolume`, saved in settings.
Hiding moves the dock off-screen instead of removing it, so the frame keeps playing; dragging
uses pointer capture on the title bar and stores `dockPos`, clamped to the window on resize.

Repeat-this-song and auto-next-off have no player command, so the page acts on the position
reports: within 0.8 s of the end it seeks to 0 (repeat one) or pauses (auto next off).
Ownership: `yt` (one object: current item, list, index, state, a capped command log for tests)
lives in the page; the single `message` listener is added once at start-up and lives as long
as the app; closing the dock clears `yt`. Titles are kept per saved item, capped at 400.
Spotify's embed exposes no such commands (decision 008), so its panel is a note only.

## Events pinned to a time zone

```mermaid
flowchart LR
  E["event {start, end: clock time in tz; tz}"] --> O["Recur.occurrences()"]
  O -->|"no tz, all-day or unknown zone"| F["floating path (unchanged)"]
  O -->|"tz"| Z["dates worked out at midday in the zone"]
  Z --> I["zoneToInstant(): clock time -> real moment (Intl, no data files)"]
  I --> V["views, reminders, sharing: real moments shown in local time"]
  V -->|"drag / paste"| W["Recur.fmtFor(): moment -> the zone's clock time -> stored"]
```

Everything downstream of `occurrences()` already worked in real moments, so the conversion sits
in that one function. A clock time that does not exist (spring) moves forward by the jump; one
that happens twice (autumn) means the first. "Skip this one" stores the date in the event's
zone (`occurrence.day`). Zone rules come from the system's own `Intl`, so nothing is downloaded.

## Library references (templates, links, notes, citations)

`refs.js` is pure: citation text (RIS, BibTeX) and finding `#lib:ID` links in cleaned rich
text. `29-refs-templates.js` holds the menus and panels. Backlinks are computed when an item is
opened by scanning the written documents (no stored reverse index, so nothing can drift).
The rich-text cleaner keeps exactly two kinds of link: http/https, and `#lib:` followed by an
id of letters, digits and hyphens.

## Fidget toys

`fidget.js` is pure physics: `spinStep` and `ballStep` take a state and a number of seconds
(capped at 1/30 s, so a late frame cannot throw the ball through a wall) and return the next
state. `31-fidget.js` owns one `fidget` object and one card element, built once and handed
back on every repaint of the Widgets panel. One `requestAnimationFrame` loop exists at most;
it ends itself on the first frame where nothing is moving, the panel is hidden or the window
is hidden, and is started again by a flick, a throw, reopening the panel or the window
becoming visible. The panel does not repaint while the spinner or ball is held.

## Character and games

`pet.js` (pure) picks the mood from what has happened and the time, the eye direction and
where to wander. `32-pet-games.js` draws it and owns one `pet` object. Flight reuses
`Fidget.ballStep` with a lower bounce; squash-and-stretch and the swing while carried are two
`Fidget.springStep` springs, knocked by landings, wall hits, petting and hand movement.

```mermaid
stateDiagram-v2
  [*] --> Idle: switched on
  Idle --> Bored: 25 s alone
  Bored --> Walking: now and then
  Walking --> Idle: arrived
  Bored --> Asleep: 90 s alone (30 s late at night)
  Idle --> Dancing: music playing
  Idle --> Held: pointer down
  Held --> Flying: let go in the air or thrown
  Held --> Happy: let go without moving (a pat)
  Flying --> Shocked: hits a wall or the floor (0.65 s)
  Shocked --> Flying: still moving
  Dizzy --> Cross: 1.8 s (then sulks 3.5 s; a pat clears it)
  Flying --> Dizzy: hard landing
  Flying --> Idle: soft landing
  Asleep --> Happy: a reminder, a ticked task, a pat
  Happy --> Idle: 2.5 s
  Dizzy --> Idle: 1.8 s
```

Timers: a one-second "think" interval and one pointer listener exist only while the character
is on; one animation loop runs only while it is flying, walking or a spring is still moving,
and never while the window is hidden. Switching it off removes the element, both listeners,
the interval and any pending frame. `g2048.js` is the pure rules of 2048; its card is built
once and updated in place.

## News

`online::news` fetches one feed (https only, a named public host, 8 MB at most) and
`parse_feed` reads RSS 2.0, RSS 1.0 or Atom into `{ name, items }`, dropping markup and any
link that is not https. The News card keeps the result in `settings.news.cache` so headlines
show offline, and fetches again when the card is shown after 30 minutes. Nothing is fetched
while `newsOn` is off. The character's hair, ears, arms, legs and skirt are turned by a third,
looser spring (`--hair`), set as a style property each frame while anything is moving.

## Network commands and threads

`online_search`, `online_download`, `online_free_copy`, `news_feed`, `youtube_titles`, `youtube_playlist`, `mail_setup`, `mail_check`, `launcher_scan` and `launcher_open` run through
`off_the_pool` (a blocking thread per call), like the weather commands. They wait on other
computers and pause on purpose between requests; run directly on the async command threads
they stalled saving and every other command (found and fixed in 2.5.0-alpha.6).

## Quick capture

```mermaid
sequenceDiagram
  participant OS as Operating system
  participant G as global-shortcut plugin (main thread)
  participant M as main.rs quick_capture()
  participant P as Page (30-quick-capture.js)
  OS->>G: Ctrl + Alt + H pressed
  G->>M: handler (Pressed only)
  M->>M: note whether the window was hidden or minimised, then show it
  M->>P: event quick-capture(restore)
  P->>P: box opens, Enter -> reminder (a time was found) or undated task, save()
  P->>M: quick_capture_done(restore) -> hide or minimise again
  Note over G,M: registering fails cleanly if another program holds the keys, and Settings shows why
```

The hotkey is registered from Rust only (`quick_capture_set`); the page has no permission to
register shortcuts itself. It uses the existing window instead of a second one (decision 009).

## Backups

```mermaid
sequenceDiagram
  participant P as Page
  participant C as commands
  participant B as backup.rs
  participant D as Disk
  P->>C: save_data
  C->>B: run_schedule (if not checked in the last 10 min)
  B->>D: newest auto copy older than the interval? copy data file to backups/, prune beyond "keep"
  P->>C: backup_restore(name) or backup_import (after flushing its own pending save)
  C->>B: restore (under save_lock)
  B->>B: name is one of ours, file parses, migrate (refuse newer versions)
  B->>D: safety copy of the current data file
  B->>D: storage::save(migrated)
  C-->>P: ok
  P->>P: block saving, reload the page
```

## Storage layout

`%APPDATA%\Helium Workspace` (Windows), `~/Library/Application Support/Helium Workspace` (macOS),
`~/.config/Helium Workspace` (Linux):

| Path | Contents |
|---|---|
| `calendar-data.json` (+ `.bak`, `.v<N>.backup.json`) | all user data; see DATA.md |
| `library/` | library files, named `<ms>-<original name>` |
| `library/.text/` | plain-text copies used by search |
| `media/` | pictures, videos and sound placed on the notes space |
| `music/` | the user's own songs for the music player |
| `backups/helium-<kind>-<UTC stamp>Z.json` | copies of the data file; kind is auto, manual or safety (DATA.md) |
| `index.sqlite` (+ `-wal`, `-shm`) | search index, rebuilt from the files above when missing or damaged |
| `crash.log`, `hang.log` | diagnostics |

## The separate YouTube player (player.rs)

Discord, Teams and similar apps send the sound of the program whose window is shared, and its
child processes. YouTube played in Helium's web view, a child of Helium, so its sound went out
with a shared Helium window. The player is a second copy of the same program that Helium does not
start as its child, with a web view data folder of its own (so it does not share Helium's browser
process either).

```mermaid
sequenceDiagram
  participant P as Helium page (16-online-music.js)
  participant H as Helium (player::Host)
  participant F as temp/helium-player-request.json
  participant X as explorer.exe (Windows) / open -n (macOS)
  participant Q as Player copy (player::run)
  participant W as player.html (YouTube embed)
  P->>H: player_start
  H->>H: listen on 127.0.0.1:random, make a 32-byte token
  H->>F: { port, token }
  H->>X: start this program
  X->>Q: starts it (the shell is its parent)
  Q->>F: claim (rename, only one copy can), read, delete
  Q->>H: connect, "HELLO <token>"
  alt wrong token
    H-->>Q: closed
  end
  Q->>W: open the small window
  W->>H: { kind: ready } (via player_reply)
  H->>P: player-msg ready
  P->>H: player_send { kind: load, src: youtube-nocookie embed }
  H->>Q: the line
  Q->>W: player-cmd load
  W-->>P: { kind: msg, origin, data } for each YouTube report
  Note over P: the same commands and reports as a frame in this window
```

State: `Host` (in `AppState`) owns the listener port and token behind one mutex and the live
connection behind another; one accept thread and one reader thread per connection, both ending
when the connection closes. The player has one reader thread and quits when Helium closes the
connection. Closing the player window hides it and tells Helium, which stops the music. If the
player does not say "ready" within 15 s, the page plays YouTube in its own dock instead and says so.
Untested: the Windows parent-process behaviour and Discord's handling of it were only reasoned.

## Gmail alerts (mail.rs)

`mail_setup` checks the address and app password by logging in, then stores them with
`CredWriteW` (generic credential "Helium Workspace/Gmail"). `mail_check` reads them back with
`CredReadW` and runs: `LOGIN`, `EXAMINE INBOX` (read-only), `UID SEARCH UNSEEN`, `UID FETCH`
of the newest 10 with `BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)]`, `LOGOUT`, over rustls with
the webpki root certificates. Replies are read with a 4 MB ceiling and 20 s timeouts. The page
polls every 5 minutes while Gmail is on and notifies only for message numbers above
`gmailLast`. Network calls run off the async pool, like the other network commands.

## The workspace lock (lock.rs, 47-lock.js, 2.7)

```mermaid
stateDiagram-v2
    [*] --> Off
    Off --> Unlocked: Turn on (password) / seal data, backups, Library text; restart
    Unlocked --> Locked: Lock now, Ctrl+Shift+L, idle, minimised / save, forget key, reload
    Locked --> Unlocked: right password / key from lock.json
    Locked --> Unlocked: recovery key + new password / new recovery key
    Unlocked --> Off: Turn off (password) / open everything, remove lock.json; restart
```

```mermaid
sequenceDiagram
    participant P as Page
    participant R as Rust (lock.rs)
    participant D as Data folder
    P->>R: lock_status
    R-->>P: { enabled: true, unlocked: false }
    P->>R: load_data
    R->>D: read calendar-data.json (sealed)
    R-->>P: { locked: true, reminders } (lock-reminders.json)
    Note over P: lock screen, reminders ring from it
    P->>R: lock_unlock(password)
    R->>D: lock.json, unwrap the key (Argon2id)
    R-->>P: true
    P->>P: reload, load_data now opens the sealed file
```

Threads: the key lives in one process-wide `Mutex<Option<Key>>`, taken briefly and never while another lock is held. Argon2id runs on the blocking pool (`off_the_pool`). While the lock is on, `search.rs` uses a shared in-memory database (`file:helium-search-index?mode=memory&cache=shared`) that lives as long as its writer's connection.

## The Lab, share files, code blocks (2.7)

- The Lab (`46-lab.js`) draws seven tabs; Sequence ID's page is unchanged (`39-seqid.js`) and is shown in the Lab. Lab timers keep one timeout to the next due timer (and a one-second repaint only while the Lab is shown); ringing goes through `notify`.
- Share files (`48-share.js`) build and check the JSON; `share.rs` seals and opens `.helium-enc`.
- Code blocks (`51-code.js`) load Monaco from `web/vendor/monaco` on first use; its workers come from the app's own files. A block's colours are drawn, never saved.
- Web apps (`35-desktop.js`, `reader.rs`) open in windows labelled `web-<id>` with the reader's rules and no capabilities.

## Added in 2.7.0-alpha.2

| Part | What it does |
|---|---|
| `code.rs` + `51b-code-library.js` | Library › Code: a folder of real code files (path checks, atomic and lock-sealed writes, trash with undo) edited with Monaco: Explorer, tabs, auto save, status bar, Ctrl + P. Decision 016. 2.8: every command takes an optional `project`; `code::Place` is Helium's folder (sealed writes, `code/.trash`) or a project folder (plain atomic writes that keep permissions, links resolved and kept inside the root, `.git`/`node_modules`/`target` hidden, trash in `code-trash/<id>` beside the data file). Decision 028. |
| `pdfpass.rs` + `40-pdf.js` | 2.8: a password-protected copy of a Library PDF with lopdf (AES-256, revision 6, a random file key and owner password, every permission allowed, a file /ID added if missing); refuses an encrypted PDF and a password under 6 characters, over 127 bytes, with control characters, or that NFKC normalisation would change (qpdf and poppler do not normalise). The reader asks for a password through pdf.js `onPassword`. Decision 029. |
| `32-pet-games.js` (news) + `44-dashboard.js` (`hdNews`) | One merged, newest-first list from every feed (`newsItems`), with source, age and the feed's own summary; the Desktop card shows the five latest. `online::parse_feed` now returns `summary` too. |
| `00-core.js` (`keepPlace`, `placeKey`) | Wraps each section's redraw: notes the scroll offsets of every scrolled box under the root and the focused control, redraws, then matches each to its replacement by id, `data-key`/`data-value` chain or tag+class+position and puts them back. Used by the Calendar, Boards, Notes, Library, Lab, Settings, Desktop and Widgets renders. Decision 024. |\n| `reroute.rs` | Windows only: a **helper process** (this exe with `--reroute-helper capture <pid> <mute>`) captures the audio of Helium's WebView2 process tree (process loopback) and writes raw 16-bit 48 kHz stereo to its stdout, `stage:`/`error:` lines to its stderr. Helium reads it on `reroute-pcm` and plays it from Helium.exe through rodio; `reroute-log` copies the stderr to reroute.log. `stop` closes the helper's stdin, kills it after 3 s, joins. A helper that ends badly in mute mode is followed by `--reroute-helper unmute <pid>`. Crash guard `reroute.starting`. Decisions 017, 020. |
| `share.rs` `pack` / `unpack` + `48-share.js` | Attachments in share files (version 2). |
| `46b-lab-api.js`, `lab.js` (`STRIPS`, `apiProfile`) | Lab › API strips and their numerical profiles. |
| `52-desk-custom.js` | The Desktop's Customise panel, presets, Surprise me, Pinned and Coming up. |
| `55-portfolio.js` | Portfolios: page, windows, showing and sharing (3.6). |
| `19b-drag-end.js` | Ends a drag whose `dragend` never came (3.6). |
| `52b-templates.js` | Templates for events, cards and Life Notes. |
| `27b-focus-chart.js`, `habits.js` (`focusTotals`, `fromText`) | The focus log chart; habits made from a note. |
| `32-pet-games.js` (character) | `petScale` sizes the whole character (`pet.size`, 0.6–3, clamped to 85% of the window's height and 50% of its width); `petFit` resizes the box and any VRM or Live2D canvas. |
| `32b-pet-vrm.js` + `web/vendor/vrm/helium-vrm.js` | VRM characters (three.js + three-vrm, loaded on first use). Framed from the skeleton; the hips keep their rest height. `petPlace` passes the screen position to `move`, which moves scene and camera together so spring bones swing; chest spring joints are deleted at load. Bundle rebuilt from `entry.js` with esbuild (`--bundle --minify --format=iife`). Decisions 018, 021. |

```mermaid
sequenceDiagram
    participant P as Page (51b-code-library.js)
    participant R as Rust (code.rs)
    participant D as Disk (data/code)
    P->>R: code_read("game/Server.luau")
    R->>R: resolve(): plain parts only, under data/code
    R->>D: read, open_bytes (unseals if the lock is on)
    R-->>P: text (or "not text" / "too large" / "not there")
    Note over P: Monaco model per tab, typing marks it unsaved
    P->>R: code_write(path, text) 0.9 s after typing stops, or Ctrl + S
    R->>D: write_maybe_sealed (temp file, then rename)
    R-->>P: ok, or an error the page shows and keeps the tab unsaved
```

```mermaid
stateDiagram-v2
    [*] --> Off
    Off --> Starting: Settings › Music › On
    Starting --> Capturing: WebView2 found, loopback activated
    Starting --> Off: refused (message under the setting)
    Capturing --> Capturing: packets → 1 s buffer → rodio (Helium.exe)
    Capturing --> Off: Off, or the app exits (WebView2 unmuted)
```

## Added in 2.7.0-alpha.3

| Part | What it does |
|---|---|
| `seqid.js` `rankSpecies` | Species from BLAST hits (closeness to the best), apiweb's identification of a linked API strip, and the genus typing score (weights 0.6 / 0.3 / 0.1 over the parts present); strains from BLAST titles; conflicts. |
| `live2d.rs` + `32c-pet-live2d.js` + `web/vendor/live2d` | The `heliumlive2d:` scheme (only `<data>/live2d`), the core and model imports, the Live2D character. Decision 019. |
| `ytlist.rs` `progress` | What the playlist reader is doing, polled once a second by the player while it reads. |

```mermaid
sequenceDiagram
    participant P as Page
    participant S as heliumlive2d scheme (live2d.rs)
    participant D as data/live2d
    P->>S: <script src=".../core.js">
    S->>D: live2dcubismcore.min.js (added by the user)
    S-->>P: text/javascript, nosniff
    P->>P: vendor/live2d/helium-live2d.js (app's own)
    P->>S: XHR models/<name>/<file>.model3.json, .moc3, textures
    S-->>P: files from models/<name> only (others 404)
```

## Long YouTube playlists

Since 2.7 the list is read first by `ytlist.rs`: a hidden in-app YouTube page runs `ytlist.js`, which pages through `youtubei/v1/browse` from inside the page with YouTube's own session values (the direct way below stopped at 100 songs). The longer of the two answers is kept. Since 2.7.0-alpha.2 the hidden page answers YouTube's cookie question (the `SOCS` cookie, then the `continue` address back to the playlist), records the pages it went through, and the player says why when the whole list could not be read instead of offering YouTube's own paging past 200.

`online::youtube_playlist` reads `ytInitialData` from youtube.com/playlist (first 100 songs) and
follows `continuationCommand` tokens through `youtubei/v1/browse` (100 a page), up to 5,000 songs
or 60 pages, understanding both `playlistVideoRenderer` and `lockupViewModel` entries. Not a
documented API. The page keeps its own order of the whole list (`yt.order`, shuffled by the app
when Shuffle is on) and loads the player with up to 200 songs at a time through the player's
`loadPlaylist` command; picking a song outside the loaded 200, Next at the last and Previous at
the first load a new 200. When the list cannot be read, the earlier 200-at-a-time paging is used.

## Web app windows (reader.rs)

`reader.rs` opens the windows of your web apps: one window each, label `web-<id>`, at an http(s) address
(`WebviewUrl::External`). They are in no capability file, so pages in them cannot call the app's commands. Until
3.3.0 the same code also opened a reader window for "View in Library"; that is a tab in Library › Browser now
(decision 049). `download_to`, `library_kind` and `download_done` are shared with the tabs in `watch.rs`: a PDF,
EPUB or text file is written to a temporary folder of Helium's own, copied into the Library with `library::import`,
and the page is told (`reader-saved`).

### Sequence ID in 3.0.1
`rank()` returns `missing`, the genera in the result that the trait table has no entry for, and
`rankSpecies()` returns `unresolved`, the groups 16S cannot separate (`UNRESOLVED_16S`), capping the
top species' confidence at Medium while one is flagged and no API strip has decided. `qcSequence()`
checks a read before anything is sent (length, ambiguity, primers, with `findPrimers` matching IUPAC
letters both ways and allowing two mismatches within 60 bases of either end) and the run page offers
the trim rather than applying it. The genus traits themselves are now `BUILT_IN` in `traits.js`
merged with `settings.prefs.traitTable` through `tableWith()`, which is what `renderSeqId` passes as
`table`; the editor is the Lab's Trait table tool. See docs/SEQUENCE-ID.md for each of these.

### The Lab's sections (3.0.1)
`LAB_SECTIONS` and `LAB_TABS` in `web/src/46-lab.js` hold the two levels: a section's id and name, and each tool with the section it belongs to. The title-bar strip (`#lab-sections`) shows the sections; `labToolList()` builds the tool list (`#lab-tabs`) in the side panel from the section showing. `labSectionOf(tool)` keeps any old entry point working: `goLab('api')` sets both the tool and its section. `goLabSection(sec)` remembers the last tool used in each section. The tools' buttons keep `data-lab-tab`, so existing links and checks are unaffected.

## Internet (Watch in the code) and Stage mode (2.8)
On screen this section is called Internet since 3.3.1. The code, the profile folder and the saved data keep the name `watch`.

Watch (`web/src/60-watch.js`, `src-tauri/src/watch.rs`, decision 025) shows sites the user added, each in a tab that is a real browser view inside the main window. The page owns the list (`settings.prefs.watch`, see DATA.md) and a black `.watch-stage` box; Rust lays the tab's child webview over that box and never lets the two talk.

```mermaid
sequenceDiagram
  participant U as the owner
  participant P as App page (60-watch.js)
  participant R as watch.rs
  participant W as Child webview (the site)
  U->>P: picks a Watch tab
  P->>R: watch_open(id, url, box)  [async]
  R->>R: label from id, https only, under the open cap
  R->>W: add_child(builder: own profile, on_navigation, on_new_window, on_download)
  R-->>P: label
  loop every 300 ms and on resize
    P->>P: box moved? a dialog over it? an alert in the way?
    P->>R: watch_bounds / watch_shown
  end
  U->>W: presses T inside the page
  W->>R: navigation to https://helium-watch.invalid/key/t
  R-->>W: refused
  R-->>P: event watch-key {t}
  P->>P: Stage mode: chrome hidden, box = whole window
  P->>R: watch_bounds(whole window)
  U->>P: another section
  P->>R: watch_hide_all (tabs stay open, hidden)
```

- **Lifecycle (2.9).** A tab is made the first time it is picked and kept (hidden) while another tab or section shows. **Unload** (`watch_unload`) reads the address it is on, then destroys its webview, so its sound and process stop; the page keeps the address in memory and wakes the tab there when it is picked. More than the cap (6 by default, 12 at most) puts the one used longest ago to sleep, with a toast; so does auto-sleep (5, 10 or 30 minutes hidden; never the active tab, in Stage mode, or a tab playing sound). On Windows a tab hidden 30 s is paused with `TrySuspend` and resumed when shown. A hidden 1×1 **keeper** webview (`watchkeep`, not a `watch-` label, so never a tab) on the same profile keeps the browser process, and session sign-ins, alive while every tab sleeps. Clear Watch browsing data closes every tab and the keeper and deletes `watch-profile`.
- **Collections (2.9, decision 030).** `settings.prefs.watch.groups` holds collections of site ids; row 1 of the strip (`#watch-groups`, in the top bar) shows them, row 2 (`#watch-tabs`, in the view) the sites of the one picked. One reader, `cleanWatch`, repairs every shape (2.8 files, duplicates, bad ids) and `watchCommit` rewrites the flat `sites` list in collection order on every edit.
- **Three surfaces (3.0.1).** The same engine draws Watch, **Lab › Online › Lab sites** and **Library › Browser**. Each collection carries a `surface` field (`watch`, `lab` or `library`), and `watchUI.surface`, set by whichever view is drawing, decides which collections and sites are shown (`vWatchGroups`, `watchGroupsOf`). A surface's first collection is made the first time it is opened ("Lab sites", "Reading"). `watchIsShown()` replaces the old `state.mode === 'watch'` test everywhere, so the sync loop, the key handlers and the redraws follow the browser into the Lab and the Library. Outside Watch the collections strip is drawn in the view (`#watch-groups-in-view`) because `#watch-groups` lives in Watch's own title bar, and the Watch side panel stays Watch's. **Sign-ins, cookies and the tab cap are shared** between the three: one browser profile in `watch.rs`, by design, so a site signed in to in the Lab is signed in in Watch. `WATCH_PRESETS` holds the sites offered on an empty Lab or Library browser; nothing is preset and nothing is contacted until a site is opened.
- **Signals from a site (2.9).** The page script also hands Ctrl+Tab and Ctrl+Shift+Tab to the app (next and previous site, with the keyboard inside the site), and, outside Windows, `audio-on` / `audio-off`. Windows reports sound with `IsDocumentPlayingAudioChanged`. The WebView2 event tokens of each tab are kept (numbers only) and removed before its webview closes.

```mermaid
stateDiagram-v2
  [*] --> NotOpened
  NotOpened --> Active: picked
  Active --> Hidden: another site or section
  Hidden --> Active: picked
  Hidden --> Paused: Windows, 30 s hidden (TrySuspend)
  Paused --> Active: picked (shown resumes it)
  Active --> Sleeping: Unload
  Hidden --> Sleeping: Unload, cap, auto-sleep
  Paused --> Sleeping: Unload, cap, auto-sleep
  Sleeping --> Active: picked (new webview at the saved address)
  Sleeping --> NotOpened: restart (the address is memory only)
```

```mermaid
sequenceDiagram
  participant P as Page (60-watch.js)
  participant R as watch.rs
  participant W as Tab webview
  participant K as Keeper webview
  P->>R: watch_unload(label)
  R->>W: url() (pushState included), https only
  R->>K: ensure_keeper (hidden, about:blank, same profile)
  R->>W: remove WebView2 handlers (Windows), close()
  R-->>P: address or null
  P->>P: Sleeping, toast with Wake
  P->>R: watch_open(id, address, box) when picked
  alt address refused
    P->>R: watch_open(id, the site's own address, box)
  end
```
- **Covering.** A child webview is drawn over the page, so while one of the page's own overlays is open (`.overlay`, the palette, Widgets, the music and alarm panels, the right-click menu, the lock screen) the tab is hidden; an alert card or the toast shrinks it from the bottom instead.
- **Threads.** All Watch commands are async (wry#583). Webviews belong to Tauri and are found by label (`watch-<id>`); `watch.rs` keeps no handles, so nothing outlives a closed tab.
- **Stage mode** for a Watch tab hides the app's chrome and gives the tab the whole window; whether the site's video then fills it is the site's choice. For a Library video and the YouTube player in this window, Stage mode is the page's own (`web/src/61-stage.js`): the element is fixed over a black page, with Space, ←/→ and ↑/↓ while it is on; alerts stay on top. The volume of local media is one setting (`stageVolume`); the position in each Library video is the item's own, as before. F11 is separate.

```mermaid
stateDiagram-v2
  [*] --> Normal
  Normal --> Stage: T / double-click / Stage button
  Stage --> Normal: Esc / T / button / another section / the video goes
  Stage --> StageFullscreen: F11
  StageFullscreen --> Stage: F11
  Normal --> Fullscreen: F11
  Fullscreen --> Normal: F11
  Fullscreen --> StageFullscreen: T
  StageFullscreen --> Fullscreen: Esc
```


**Side panel (2.9.0-alpha.4):** `renderWatchSide()` fills `#side-watch` (shown only in Watch) from the same data and state as the tabs: it is drawn with `renderWatch()` and with `renderWatchTabsIfShown()`, so every state change (unload, sleep, pause, sound) reaches both. It has no timers or listeners of its own beyond its elements; the right-click menus are shared (`watchSiteMenu`, `watchGroupMenu`), and so is dragging (`watchDragProps`). Folded collections live in `settings.watchSideClosed`. The child webviews sit over `#view`'s `.watch-stage` box only, so the panel never sits under a page.
## Projects and developer links (2.8b)
Projects (`web/src/62-projects.js`; `projects.rs`, `devlinks.rs`, `gitstatus.rs`; decisions 026 and 027). The page holds no paths it can use: it shows what `projects_list` returns and sends back a project id and, for "File at line…", a relative path.

```mermaid
sequenceDiagram
  participant U as the owner
  participant P as App page (62-projects.js)
  participant R as Rust (main.rs)
  participant J as projects.rs
  participant D as devlinks.rs
  participant C as VS Code
  U->>P: File at line… "src/Combat/StateMachine.lua", 42
  P->>R: project_open_vscode(id, path, 42)
  R->>J: resolve(id, path)
  alt "..", a full path, a link out, missing, drive gone
    J-->>R: refused (its own message)
    R-->>P: error
    P-->>U: message under the box, nothing is started
  else inside the project
    J-->>R: canonical file path
    R->>D: find(VS Code)
    alt not installed
      D-->>R: none
      R-->>P: { missing, message, download }
      P-->>U: toast with "Get it (needs internet)"
    else found
      R->>D: launch(Code.exe, [root, "--goto", "file:42"])
      D->>C: start, argument list, no shell
      D-->>R: ok (a thread reaps the process)
      R-->>P: { ok: true }
    end
  end
```

```mermaid
classDiagram
  class Project {
    +String id
    +String name
    +String root
    +u64 added
  }
  class ProjectsFile {
    projects.json
    at most 50, written atomically
  }
  class Refused {
    <<enumeration>>
    TooLong
    Parent
    Absolute
    Outside
    Missing
    RootGone
  }
  class Tool {
    <<enumeration>>
    VsCode
    GitHubDesktop
  }
  class Task {
    events[].project
  }
  class FocusEntry {
    focusLog[].project
  }
  ProjectsFile "1" o-- "*" Project
  Project ..> Refused : resolve_in
  Tool ..> Project : launch with resolved paths
  Task ..> Project : id only
  FocusEntry ..> Project : id only
```

Threads and ownership: every command runs on the blocking pool (`off_the_pool`); `projects.rs` holds one `Mutex<()>` while it reads or writes `projects.json` and never calls out while holding it. `devlinks::launch` spawns the program and a short-lived `devlink-wait` thread that only waits for it to exit, so no finished process is left unreaped; nothing keeps a handle to the started program. git status opens the repository, reads, and drops it in the same call (no cache in Rust); the page keeps the last answer per project for 30 seconds (`pjUI.status`, one entry per project, removed with the project).

## Stream privacy (2.9, decision 031)
`privacy.rs` keeps the switch (`privacy.json`, read at start, fail closed), masks or holds OS notifications in `notify` and `alarm_ring` whatever the page sent, refuses to open the reader and web app windows while on, hides native surfaces the page cannot censor (every Watch tab, `reader` and `web-*` windows, Helium Player through its `hide` / `unhide` messages) the moment Private turns on, sets content protection, and owns the Private hotkey (one global-shortcut handler: the Private shortcut, else quick capture). The page (`00b-privacy.js`) renders every censorable thing through `pvText`, `pvItem`, `pvEvHidden`, `boardName` and `pvAttr`; `el()` turns the fixed bar `PV_BAR` into an empty `.pv-mask` (`role=img`, "hidden for streaming"); `document.title` is masked at its setter; `toast()` says "Notification" unless `{ safe: true }`; alert cards go through `pvAlert` (held) and `pvCardText`. Secret fields are made only by `secretInput` (a Node test enforces it). `69-stream-privacy.js` is the button, Settings, the hotkey event and `pvRedraw` (an opaque `#pv-veil` over the window for two frames while everything redraws).

```mermaid
stateDiagram-v2
  [*] --> Reading
  Reading --> On: privacy.json on, or unreadable
  Reading --> Off: off, or missing
  Off --> On: button, hotkey (Rust first: native windows hidden), palette
  On --> Confirming: button
  Confirming --> On: Stay private, Esc
  Confirming --> Off: Show (Rust shows the windows it hid, held notifications go out)
```

```mermaid
sequenceDiagram
  participant K as Hotkey (any program)
  participant R as main.rs / privacy.rs
  participant P as Page
  K->>R: Ctrl+Shift+H
  R->>R: on, written atomically
  R->>R: hide Watch tabs, reader, web apps, Player, content protection
  R-->>P: privacy-on
  P->>P: veil, redraw every view through the helpers, veil off
  Note over R: notify() from now on: "Notification", or held
```

## Windows Hello and sealed Library files (2.9, decisions 032 and 033)
`hello.rs` (Windows: `KeyCredentialManager` create, open, sign, delete; elsewhere a scripted-test stand-in) gives a secret from a Hello signature; `lock.rs` keeps the third key copy (`hello_attach`, `hello_unlock`, `hello_detach`). `lockfiles.rs` seals and opens `library/`, `media/` and `music/` in pieces (`Sealed::piece`, `range`, a seeking `Reader` for the music decoder and the zip-based readers), seals them in a background thread (`lock-seal-files`, progress as `lock-files` events) after setup and every unlock, opens them all before the lock goes off, and serves the `heliumfile:` scheme (`serve`: plain names in the three folders only, ranges, 403 while locked). main.rs registers the scheme as asynchronous: the main window only, the work on a thread of its own.

```mermaid
sequenceDiagram
  participant P as Page (main window)
  participant S as heliumfile: (main.rs)
  participant L as lockfiles.rs
  participant D as Disk
  P->>S: GET /library/<file>, Range: bytes=a-b
  S->>S: webview is "main"? else 403
  S->>L: serve(data, path, range) on a thread
  L->>L: plain name, one of three folders, locked? 403
  L->>D: read only the pieces a..b touches
  L-->>S: 206, Content-Range, the bytes
  S-->>P: answer (Content-Range exposed)
```

## Language servers (2.9, decision 034)
`lsp.rs` finds a server (`find`: luau-lsp in the resource folder's `lsp/`, or beside the portable exe; rust-analyzer on PATH or in `~/.cargo/bin`; pyright run with Node, pip's pyright-langserver, or pylsp), starts it with fixed arguments and no shell in the Code tab's folder (`Servers::start`), and frames JSON-RPC (`read_message`, `frame`). The page's client (`web/lsp.js`, pure and tested in Node) and `web/src/70-code-lsp.js` (sessions, Monaco providers, status bar) never see a path: Rust swaps `file:///helium-root` for the folder's real address going in (`to_real`), and every spelling of that address (`canon`) and its plain path (`hide_plain`) for the virtual one coming out.

Threads and ownership: `AppState.lsp: Arc<Servers>` holds a mutex map of running servers (child, stdin, last use); the lock is never held while emitting. Each server has a reader thread (stdout → `lsp-msg` events to the main window; at the end it waits 150 ms for the last error lines, then sends `msg: null` with a plain-words reason) and a stderr thread (the last 20 lines, kept only while the server is Helium's). One reaper thread (holding a `Weak`) stops servers unused for 10 minutes. At most 4 servers. All stop at exit (`RunEvent::Exit`), on `lock_now`, and on `lsp_reset` (the page calls it when it loads). The page ends its sessions when the Code tab switches folder; each open file has at most one change listener (it goes with the model) and one 250 ms change timeout (cleared when the file closes).

```mermaid
sequenceDiagram
  participant E as Monaco (page)
  participant C as 70-code-lsp.js + lsp.js
  participant R as main.rs / lsp.rs
  participant S as luau-lsp (process)
  E->>C: a .luau file opens
  C->>R: lsp_start("luau", project)
  R->>S: spawn (no shell, cwd = folder), reader + stderr threads
  R-->>C: { id }
  C->>R: lsp_send(initialize, rootUri file:///helium-root)
  R->>S: Content-Length framed, real address in place
  S-->>R: result / publishDiagnostics (real addresses)
  R-->>C: lsp-msg (virtual addresses, plain path hidden)
  C->>E: markers, completions, hover, definition
  Note over R,S: idle 10 min / lock / folder switch / exit: kill, reader sends msg null
```

```mermaid
stateDiagram-v2
  [*] --> starting: first file of the language opens
  starting --> ready: initialize answered
  starting --> failed: no server / it exits (reason shown)
  ready --> [*]: folder switch, lock, turned off, idle 10 min, exit
  ready --> failed: the server exits by itself
  failed --> starting: Restart, or the next file opens
```

## Assistants (3.0, decision 036)
`mcp-helper/` builds `helium-mcp` (MCP over stdio; lists the tools, passes calls on). `mcp.rs` is the door: `Door::start` binds 127.0.0.1:0, writes `mcp.json`, and runs one accept thread plus one thread per connection (at most 4); each call gets an id, a one-slot channel in `waiting`, and is handed to the page as an `mcp-call` event; `mcp_answer` (a command) completes it, or it times out after 120 s. `Door::stop` (Assistants off, `RunEvent::Exit`) sets the stop flag, shuts the sockets, drains `waiting` and deletes the file. `Door` also counts connections that gave the token (`connected()`, kept right by a drop guard on every exit path) and remembers when one was last seen; each change is an `mcp-conn` event, and `mcp_status` reads both without changing anything. The MCP button (`#btn-mcp`, bottom of the side bar) and its panel (`#mcp-pop`) are drawn by `mcpPaint` / `renderMcpPanel` from that status and `asstUI`; one document listener closes the panel. `72-assistants.js` holds the tools, the sharing rules (`asstShare`, `pvAlways`), the one-at-a-time Allow / Deny question and a 100-entry log in memory.

```mermaid
sequenceDiagram
  participant C as Claude
  participant H as helium-mcp (stdio)
  participant D as Door (mcp.rs, 127.0.0.1)
  participant P as Page (72-assistants.js)
  C->>H: tools/call add_task
  H->>D: token line, then {id, tool, args}
  D->>D: token ok? locked? name and size ok?
  D->>P: event mcp-call {call, tool, args}
  P->>P: area allows a write? validate, escape
  P->>P: Allow / Deny question (one at a time)
  alt Allow
    P-->>D: mcp_answer ok {added}
  else Deny, or 120 s pass
    P-->>D: mcp_answer error "denied" / timeout
  end
  D-->>H: {id, ok, result | error}
  H-->>C: content, isError
```

### Editing (3.3, decision 048)
`web/assist-kinds.js` says what each kind of item is, `web/assist.js` reads, checks and works out changes,
`web/assist-text.js` turns Markdown into rich text. All three are pure and tested in Node.
`72b-assist-edit.js` gives them a draft and what only the page knows, and keeps an allowed draft.

```mermaid
flowchart LR
  T["72b-assist-edit.js<br/>asstDraft, asstCtx, asstShared, asstKeep"] --> A["assist.js<br/>describe, find, get, plan"]
  A --> K["assist-kinds.js<br/>31 kinds: area, fields, make, apply, drop"]
  K --> X["assist-text.js<br/>Markdown to rich text"]
  K --> P["pages.js, srs.js, habits.js, sheet.js, remind.js"]
  T --> S["72-assistants.js<br/>permissions, question, log"]
```

```mermaid
sequenceDiagram
  participant C as Claude
  participant T as change_items
  participant A as Assist.plan
  participant U as Person
  C->>T: changes [create, update, delete]
  T->>T: draft = copies of the parts these kinds may touch
  T->>A: plan(ctx, draft, changes)
  alt something is wrong
    A-->>C: which change, why, nothing changed
  else nothing would differ
    T-->>C: unchanged, no question
  else
    A-->>T: lines (old -> new), results, which parts
    opt another window is open
      T->>T: wait, at most 110 s
    end
    T->>U: the list, Deny has the focus
    U->>T: Allow
    T->>A: plan again on a new draft
    alt the words differ
      T-->>C: something changed meanwhile, nothing kept
    else
      T->>T: asstKeep: put the parts in place, save, one undo step, redraw
      T-->>C: done, with ids
    end
  end
```

```mermaid
stateDiagram-v2
  [*] --> Waiting: another question or window is open
  [*] --> Asking
  Waiting --> Asking: it closes
  Waiting --> Refused: 110 s
  Asking --> Kept: Allow
  Asking --> Trusted: Allow for 30 minutes
  Asking --> Refused: Deny, Esc, 110 s
  Trusted --> Trusted: adds and changes go in without asking
  Trusted --> Asking: a delete
  Trusted --> [*]: 30 minutes, Ask me each time again, Assistants off, locked or closed
```

Ownership: a draft lives for one call. `asstUI` holds the question on screen, at most 5 waiting, and two timers
(the question's, the 30 minutes'), each cleared when it ends. Parts a kind does not name are handed over as they
are and only read; a unit test runs every kind with those parts frozen.

## PDF reader

`40-pdf.js` shows a Library PDF with pdf.js 6.5.438, bundled in `web/vendor/pdfjs/` (Apache-2.0,
licence alongside); nothing is fetched from the internet and `isEvalSupported` is off. The file is
read through the asset protocol, which is why the CSP's `connect-src` names `asset:`. Each page
has a box of the right size from the start; an IntersectionObserver draws pages near the screen
(canvas plus text layer) and at most `PDF_LIVE_MAX` (10) stay drawn: the oldest has its canvas
shrunk to 0×0 and its text layer emptied, so a 500-page PDF holds the memory of about 10 pages.
Highlights are stored on the item as page-relative rectangles (0..1 of the page's width and
height), so they survive zoom. Find reads each page's text once (`streamTextContent`), cached on
the open document. After the text is read, the page sends it to `library_set_text`, which writes
`.text/<file>.txt` (PDF items only, capped at MAX_TEXT) and the item gets `textAt`, which is part
of the search index's fingerprint, so the index picks the text up. Leaving the Library, or
opening another item, calls `pdfClose()`: the observer is disconnected, the pdf.js document and
its worker are destroyed.

**What pdf.js loads by itself** (`pdfParts()`, used by the reader and by Quick Look): letters of other alphabets (`cmaps/`), the standard fonts, and
the decoders for scanned pages (`wasm/`: JPEG 2000, and JBIG2 with fax images). They are asked for by the worker, which reads a relative address from
its own folder; until 3.7.2 the addresses were relative, nothing was found, and every scanned book was blank pages. They are full addresses
now, and `test/pdf.test.js` holds that. Each decoder is there as WebAssembly (about six times faster on a large page) and as plain JavaScript, which pdf.js
takes when WebAssembly is not allowed. A page that cannot be drawn says so.

## Speech to text

Design in docs/SPEECH.md (decision 012). The page (`42-speech.js`) decodes sound with an
`OfflineAudioContext` at 16 kHz and sends raw f32 samples to `stt_transcribe`, which runs on a
blocking thread; `Stt` allows one job and one download at a time (`busy` / `downloading` flags
cleared by a drop guard on every path). The model is loaded per job and dropped with it. The
download streams to `speech/<model>.part`, hashes as it goes, and is renamed only when the SHA-1
matches; `stt-progress` events carry `{ got, total }`.

## Vault

Format, diagrams and requirements are in docs/VAULT.md (decisions 011 and 053). `Vault` sits in `AppState` behind an `Arc`, so
the watcher thread can hold it. Each `vault_*` command runs on a blocking thread and holds the `open` lock for the whole call.
The watcher (`vault-watch`) wakes every 30 s, saves back copies other programs changed, locks an unused vault and emits
`vault-locked` with the names of copies it could not save; it ends when `shutdown` drops its channel at `RunEvent::Exit`, which
also wipes the key and clears the temporary folder. The page refers to picked files and to originals by number, never by path.

A double-click in Explorer starts Helium with the path (or reaches the running one through single-instance); on a Mac it comes
as `RunEvent::Opened`. Both go to `files_opened`, which keeps the paths and emits `vault-arrived`. The page asks for the names
with `vault_arrivals` and, once the vault is open, for the files with `vault_visit`.

`41-vault.js` is the page, `41b-vault-edit.js` writes text and documents: `vaultUI.view` holds the words while they are shown
and one timer that saves them, 600 ms after the first unsaved letter and at once when the window loses focus, the file is left
or the vault is locked by hand. The words are never in `state`, so they cannot reach the data file, a backup or the search.

## Sequence ID

Design, diagrams and scoring rules are in docs/SEQUENCE-ID.md (decision 010). `seqid.rs` talks to NCBI; `web/seqid.js` (pure) reads FASTA, finds the common ancestor and ranks genera; `web/traits.js` is the genus trait table; `39-seqid.js` is the page. One timeout checks waiting runs every 5 s and only while some are waiting; each run asks NCBI no sooner than its estimated time and then once a minute.

## Saving: one write at a time

`save_data` runs on Tauri's async pool, so two calls can run on different threads and take
`save_lock` in either order. The page therefore sends one write at a time: a change made while a
write is running asks for one more write, which takes the newest data (`writeData` in 00-core.js).

## Sound output

`Cmd::Output(name)` makes the music engine drop its output and reopen it on the named device
(`cpal` description name), falling back to the system default when the device is missing; what
was playing is restarted. Page sounds (YouTube, Spotify, clips) are not routed: they use the
system default.

## Desktop dashboard

`44-dashboard.js` builds the cards from state on each `renderDesktop()`; nothing is cached, so
every card is current when the Desktop is shown. Hidden cards are `desktop.cards.hidden`. The big
clock uses one timeout, re-armed for the next minute only while the clock is on the page, so
leaving the Desktop ends it. A card that throws is replaced by a short notice and logged, so one
broken card cannot blank the page. Weather shows the last forecast kept (no fetch from here); the
vault card shows locked or unlocked and a count, never names.

## Desktop (app launcher)

```mermaid
sequenceDiagram
  participant P as 35-desktop.js
  participant M as main.rs
  participant L as launcher.rs
  participant F as launcher-allowed.json
  P->>M: launcher_scan
  M->>L: scan (off the pool)
  L->>L: walk Start Menu and desktops (.lnk, .exe, .url), skip uninstallers
  L->>L: icon: SHGetFileInfoW large icon -> PNG -> data URL (macOS: none, a letter tile)
  L->>F: add every path found
  L-->>P: [{ name, path, icon }]
  P->>M: launcher_pick (system file dialog)
  M->>L: add_picked -> F
  P->>M: launcher_open(path)
  M->>L: open
  alt path not in F, missing, or not a program file
    L-->>P: error (shown as a toast)
  else
    L->>L: ShellExecuteW "open", no arguments (macOS: /usr/bin/open)
  end
```

The page owns `state.desktop` (`cleanDesktop` on load); `launcher.rs` owns the allow-list and is
the only code that starts anything. A page that has been tricked cannot start an arbitrary path
because the check happens in Rust against paths that came from a scan or the system dialog.

## Screen capture

`36-capture.js` uses the webview's `getDisplayMedia`, so the system's own picker chooses the
screen or window and whether its sound is shared. A screenshot draws one frame to a canvas
(waiting at most 4 s for it) and saves a PNG through `library_save`; a recording uses
`MediaRecorder` (WebM, or MP4 where WebM is missing) into an array of chunks, stopped by the pill,
the system's "Stop sharing", or a 30-minute cap. Every path stops all tracks and clears the
timer, so the system's "sharing" indicator goes away. Nothing is sent anywhere.

## Sheets

`sheet.js` is pure: `parseRef`, a recursive-descent formula evaluator with cycle detection
(a cell on the current evaluation path gives `#CYCLE`), CSV and FASTA readers, and what a graph reads (`readBlock`, `columns`,
`chartData`). `37-sheets.js` owns the grid view and keeps `state.sheets` (cells stored as typed; formulas worked out on display,
cached per render).

### Graphs, statistics, plates (3.5.0, decision 057)

```mermaid
flowchart LR
  cells[cells of the sheet] --> sheet["sheet.js: formulas, headings, blocks"]
  file[plate reader file] --> plate["plate.js: wells and times"] --> cells
  sheet --> plot["plot.js: groups, replicates, SVG"]
  sheet --> analyse["analyse.js: which test, the answer in words"]
  stats["stats.js: tests, fits, curves"] --> plot
  stats --> analyse
  plot --> chart["37b: graph, options, pointing, pictures"]
  analyse --> panel["37c: Statistics tab"]
  panel --> out["a note, document, card or sheet"]
  window["37d: the plate's window"] --> plate
```

- `stats.js`, `plot.js`, `analyse.js` and `plate.js` know no page, disk or clock. They are tested in Node, `stats.js` against numbers
  printed by R 4.3 (`test/data/stats-r.R` makes `stats-r.json`).
- `Plot.draw(chart, values, { W, H, C })` returns `{ svg, hits, notes, … }`. `C` is the colours: the theme's on the page, dark on
  white for a picture. Every name from a cell passes `esc`. `hits` are the places that can be pointed at.
- `Plot.clean` and `Analyse.clean` turn any object into settings; a hand-edited file cannot break the drawing.
- **Nothing worked out is stored.** Stars on a graph and answers in the panel come from the cells each time, so they cannot be out
  of date.
- `Stats.StatsError` carries a sentence for the person. Anything else thrown is a bug and is logged.
- **Limits**: a sheet has 20,000 cells, a graph 24 groups before colours repeat. Fisher's exact test stops after 500,000 steps and
  estimates from 200,000 tables with a fixed seed, so the same numbers give the same answer.
- **Lifetimes**: listeners are on the chart's own element and go with it. A picture's object URL is let go after it is used.

## Tables in rich text (3.5.0)
`05b-rt-tables.js` is one tool for every place with rich text: notes, Life Notes, documents, notes beside a PDF, the Vault, project
pages and `#f-desc`. It works on the DOM of the field it is in and calls that field's own `input` event, so saving and undo are the
field's. What is pasted passes the same cleaner as before; only the shape of the table is kept.

## Bytecode (3.5.0, decision 059)
```mermaid
sequenceDiagram
  participant P as 51c-bytecode.js
  participant L as luau-lsp (already running)
  participant R as bytecode.rs
  participant T as python3 / rustc
  alt Luau
    P->>L: luau-lsp/bytecode, codeGen or compilerRemarks
    L-->>P: text
  else Python or Rust
    P->>R: code_bytecode(lang, text, kind)
    R->>R: a temporary folder for rustc's answer
    R->>T: dis.dis(compile(…)) / --emit mir|asm, the text by stdin, no shell, 20 s at most
    T-->>R: text or the compiler's message
    R->>R: the folder is deleted on every path
    R-->>P: text
  end
  P->>P: Bytecode.read: functions, instructions, lines
```
`bytecode.js` (pure) reads all of these into one shape and knows what each instruction does. The program is compiled, never run.

## Portfolio (3.6.0, decision 064)
`web/folio.js` (pure, tested) says what a portfolio may hold, sorts and moves its entries and writes the web page.
`55-portfolio.js` is the section. `state.folios` owns the portfolios; `pfUI` only holds which one is open, the words and
the skill they are narrowed to, the dragged entry and the full-window view. Undo makes new objects, so whatever is done
from a window first looks its portfolio up again by id (`pfGet`).

```mermaid
flowchart LR
    side["side list, page, windows (55-portfolio.js)"] --> folio["Folio (folio.js): clean, move, shown, page"]
    side --> state["state.folios"] --> store["storage.rs: data.json"]
    side --> media["media/ through mediaAdd, mediaSave"]
    state --> used["mediaInUse: pictures in use are never tidied away"]
    side --> web["Share: one web page, print, document"]
    store --> search["search.rs: kind folio"]
```

```mermaid
sequenceDiagram
    actor P as Person
    participant S as 55-portfolio.js
    participant M as media/
    participant F as Folio.page
    P->>S: Share, Save as a web page
    loop each picture, video and sound not marked own
        S->>M: fetch the file
        alt missing, over 20 MB, or 80 MB together
            S->>S: leave it out and count it
        else
            S->>S: large picture made smaller, then data URL
        end
    end
    S->>F: portfolio, sanitize, src
    F-->>S: one page without scripts
    S->>P: save dialog, and how many were left out
```

**Sharing it (3.7.0).** `pfShare(p, entry?)` is the window; `Folio.toShare` and `Folio.only` make the copy that leaves, `Folio.plain` its
text, `pfCardDraw` its picture (1200 × 630, on a canvas). The Helium file goes the way of every share file:

```mermaid
sequenceDiagram
    participant S as pfShare (55)
    participant H as 48-share.js
    participant R as share.rs
    participant F as Folio
    S->>H: shareAsFile('folio', portfolio)
    H->>F: toShare: without own, Library files and hide
    H->>R: share_pack(names of its pictures)
    alt some are too large
        H->>S: pfPackSmall: those again, smaller
    end
    H->>R: written to where the person says, sealed if there is a password
    Note over H,F: the friend's Helium
    H->>F: fromShare: cleaned, new ids, only pictures that came along
    F-->>H: a portfolio, or null if it is damaged
```

A dragged entry is one of the drags `19b-drag-end.js` watches. The browser does not always send `dragend` (the dragged card was
redrawn, or Esc in WebView2): the next movement or press without a drag going on ends it, and every section's drag state with it.

## Games that run by the clock (3.8.0, decision 079)

```mermaid
flowchart LR
  K["keys, mouse"] --> G["arGame: one canvas for each game"]
  G -- "frame of the screen, dt" --> R["rules: arcade.js, games.js, games2.js"]
  R -- "what happened" --> F["sounds, sparks, best result"]
  R --> D["draw: colours of the look, as sharp as it is large"]
  L["body.gaming: no blur behind, background rests"] --> D
```
```mermaid
stateDiagram-v2
  [*] --> Waiting
  Waiting --> Running : Space, a press or an arrow
  Running --> Paused : P, another tab, panel closed, window left
  Paused --> Running : Space or P
  Running --> Over
  Over --> Running : Space, begins anew
```
- **Ownership**: `arUI.on` is the one that runs; starting one pauses another. Its frame callback asks `gameSeen` each time and ends by itself. Nothing runs while no game does.
- **What rests meanwhile (3.8.2, decision 082)**: `arRoom` sets `arcade-on` on `<body>` and calls `wallRun`. The living background (`wallFront`) and the live sky stand still, the Widgets panel and the large window lose their blur, and round the large window it is dark. `arRoom` runs at each start, pause and end, so all of it comes back with the last of them. The background also rests under any game in the large window.
- **From a key to the picture (3.8.2)**: a key changes the state at once and shows with the next frame. `Games.snake.late` lets a turn count for the step before it. `arLayer` keeps what does not change (the board of Snake and Blocks, the wall of Bricks) on a second canvas of the same size, dropped when the game is left. While a game with a mouse runs, `a.follow` listens on the window; it is taken off at each pause.
- **Diagnostics**: `heliumDiagnostics.arcade()` gives the frames drawn and the work for one in milliseconds.

## Locks for one thing (3.8.0, decision 077)

```mermaid
flowchart LR
  subgraph Page["Helium's page"]
    M["right-click menus, Ctrl+K, padlock"] --> B["41c-boxes.js: open locks, dialogs, auto-lock"]
    B --> P["boxes.js: take, put, strip (pure)"]
    S["00-core.js: dataDoc, writeOnce"] --> B
    A["assistants, Private, reminders, workspace lock"] -- "boxHas(id)?" --> B
  end
  subgraph Rust
    BR["boxes.rs: keys, sealing"] --> V["vault.rs: Argon2id, AES-256-GCM"]
    BR --> L["lockfiles.rs: HWBOX1 files"]
  end
  B -- "text to seal, password once" --> BR
  S --> D[("calendar-data.json: boxes: [sealed]")]
  L --> F[("library/, media/, doc-media/")]
```

```mermaid
classDiagram
  class BoxOnDisk {
    id
    show: hidden or name
    name, kind, parent (only with a name)
    ring, rings
    enc: sealed contents
  }
  class Head {
    key wrapped by the password
    key wrapped by the recovery key
  }
  class OpenBox {
    key, kind, id
    was: names of files before
    text: what was sealed last
  }
  class Keys {
    Rust only
    id to 32 bytes, wiped when dropped
  }
  BoxOnDisk *-- Head
  OpenBox --> BoxOnDisk : same id, in state.boxes
  Keys ..> BoxOnDisk : opens enc
  note for OpenBox "boxUI.open. Not the contents: those are in state, strip() finds them"
```

```mermaid
sequenceDiagram
  participant U as You
  participant P as 41c-boxes.js
  participant R as boxes.rs
  participant D as Disk
  U->>P: Lock with a password
  P->>P: leave what is open of it, save everything
  P->>R: box_make(id, password)
  R-->>P: head, recovery key (shown once)
  P->>R: box_seal_files: sealed, new names
  P->>R: box_seal(contents)
  P->>R: box_forget_search
  P->>D: data file: without it, with its box
  opt older backups
    P->>R: read each, take it out, put the box in, write in one step
  end
  Note over P: any failure: names, files and data go back as they were, no lock
  U->>P: Lock it now
  P->>P: strip, historyReset
  P->>R: box_close(id): key wiped
  U->>P: password
  P->>R: box_open(id, head, enc, secret)
  R-->>P: contents, or null when it does not fit
```

```mermaid
stateDiagram-v2
  [*] --> Ordinary
  Ordinary --> Open : Lock with a password
  Open --> Locked : Lock now, idle, Ctrl+Shift+L, closing Helium, workspace lock
  Locked --> Open : password or recovery key
  Open --> Ordinary : Take the lock off
  Locked --> [*] : deleted, when both are lost
  Open --> Locked : a crash (what was written was sealed all along)
```

- **One at a time.** `boxOnce` chains opening, locking and changing, so that two never work on the data at once. `boxSealAll` runs inside each write (`writeOnce`), before `dataDoc`; when sealing fails, the write fails and nothing is written in plain.
- **Lock order in Rust**: `KEYS` is held only to copy a key out, never while a file is written or Argon2id runs.
- **What belongs to it** is one list (`KINDS` in `boxes.js`): which arrays of the data, and by what they are tied. A new kind of thing that can belong to a project has to be added there; `test/boxes.test.js` fails when a project leaves anything behind.
- **Files** used outside as well stay readable for that. Files that come in while it is open are sealed at the next write and renamed when it is locked.
- **Asked everywhere that gives data away**: `boxHas(id)` in the assistants' snapshot and edits, Private (counts as Sensitive), and the readable reminder list of the workspace lock.
- **After locking**, the last message and the menu are emptied: their words would stay in the page unseen.

## An iPhone's screen (3.8.0, decision 078)

```mermaid
sequenceDiagram
  participant I as iPhone
  participant X as uxplay-windows (yours)
  participant R as phone.rs, thread phone-screen
  participant P as 57-phone.js
  P->>R: phone_start(channel)
  R->>R: UDP on 127.0.0.1, a free port
  R->>X: arguments.txt (yours is kept), start
  I->>X: Screen Mirroring, over Wi-Fi
  X->>R: RTP, H.264
  R->>P: [flags, time, whole picture]
  P->>P: VideoDecoder, newest picture, next frame of the screen
  alt it ends at once
    R->>P: "soon": it was running already
  else it is closed
    R->>P: "ended"
  end
  P->>R: phone_stop
  R->>X: ended, with its helpers, arguments.txt put back
```

- **Ownership**: `RUN` in `phone.rs` holds the one session; its thread owns the socket, the program and the channel, and looks every 0.25 s whether it should end. `phUI.run` holds the decoder and at most one picture waiting to be drawn, which is closed when a newer one comes. Reloading the page (locking, restoring) stops a session that was left.
- **Missing packets**: `Depay` drops what cannot be whole and sets a flag. The decoder goes on with small faults; when it gives up, it waits for the next whole picture, and after five seconds the panel says what to do on the phone.
- **Limits**: a picture of at most 12 MB; packets from this computer only; nothing is started but `uxplay-windows.exe` or `uxplay`.

## The narrator (3.8.0, decision 080)

```mermaid
sequenceDiagram
  participant H as somewhere in Helium
  participant N as 58-narrator.js
  participant L as narrator.js (pure)
  participant R as narrator.rs
  H->>N: nar("done")
  N->>L: whyNot(settings, "done", now, what is in the way)
  alt something is against it
    L-->>N: "too soon", "typing", "private" …, forgotten
  else nothing is
    N->>N: 1.1 s, then the same question again
    N->>R: narrator_call: is the microphone in use?
    N->>L: pick a line not said yet
    N->>R: narrator_line(voice, id)
    R-->>N: WAV
    N->>N: music softer, sound, words at the bottom
    N->>N: every 0.25 s: has something come in the way? then silent at once
  end
```
```mermaid
stateDiagram-v2
  [*] --> Off
  Off --> Quiet : turned on (it introduces itself)
  Quiet --> Ready : the gap has passed
  Ready --> Breath : something happened, nothing in the way
  Breath --> Ready : typing, a call, something in the way
  Breath --> Speaking : a line is there
  Speaking --> Quiet : over, Esc, or something in the way
  Quiet --> Off : turned off
  Ready --> Off : turned off
  Speaking --> Off : turned off
```

- **The sounds** are made when Helium is written, not when it runs: `scripts/narrator.py` speaks the lines of `web/narrator.js` and packs them, one file for each voice in `src-tauri/narrator/`, which the program contains (about 29 MB for ten voices). Each sound carries a sum of its words; `test/narrator.test.js` fails when a line was changed and not spoken again.
- **Why a WAV**: `rodio`, which plays Helium's music, reads the Ogg Vorbis; the page needs no codec of the computer for it.
- **Ownership**: while a line is spoken `narUI` holds one `Audio`, one object URL and one timer; `narHush()` lets go of all three. One slow timer (20 s) runs only while the narrator is on; it sees what no other part reports: an hour in one place, a long pause, a title without a text, the time of day.
- **In a split view** the parts pass what happened to the page around them; only that one speaks.
- **Kept**: which lines were said and when the last one was, in the settings. Never what the remark was about.

## Office (3.7.3, decision 075; smoother in 3.7.4, decision 076)

```mermaid
flowchart LR
  subgraph Page["Helium's page"]
    OF["56-office.js: sessions, saving, tabs"] --> OT["56b-office-tools.js: Helium tab"]
    OT --> CI["cite.js: styles"]
    OT --> OX["ooxml.js: writes .docx, .pptx and .xlsx"]
    OT --> SH["Sheets, R, wall"]
  end
  subgraph Frame["office.html, one for each open file"]
    FR[office-frame.js] --> WO["word.mjs"] --> E1[["document editor"]]
    FR --> SL["slides.mjs"] --> E2[["slide editor"]]
    FR --> CE["cells.mjs"] --> E3[["spreadsheet editor"]]
  end
  OF -- "bytes, commands" --> FR
  FR -- "changed, keys, files to save" --> OF
  OF -- "read, write, look" --> RU["office.rs"] --> LF["lockfiles.rs"] --> DI[("library/")]
  SW["office-show.html, second screen"] -. "BroadcastChannel, IndexedDB" .- E2
  RU2["main.rs: office_show"] --> SW
```
```mermaid
sequenceDiagram
  participant U as You
  participant O as 56-office.js
  participant E as editor in its frame
  participant R as office.rs
  U->>E: type
  E-->>O: changed
  Note over O: 1.5 s after the last change. Going on: in the first pause of 0.35 s after 5 s, at the latest after 10 s
  O->>E: save()
  E-->>O: bytes
  O->>R: write(file, hash it came from, bytes)
  alt somebody else wrote it
    R-->>O: "changed", nothing written
    O->>U: Keep both, Only mine, Only the other one
  else sound
    R->>R: keep the original (once), temporary file, flush, rename, index the words
    R-->>O: new hash
  end
```
```mermaid
stateDiagram-v2
  [*] --> opening
  opening --> clean
  opening --> failed: damaged, too large, not Office
  clean --> changed: a change
  changed --> saving
  saving --> clean
  saving --> failed: disk full; tried again every 15 s
  failed --> saving
  saving --> conflict: written by another program
  conflict --> clean: a choice made
  clean --> [*]: closed, the frame removed
```
- **Ownership.** `ofUI.open` holds at most four sessions; the one not looked at for longest is saved and closed for a fifth. `ofClose` ends the timers, the editor and then the frame. A frame starts again when it is moved in the page, so frames stay in `#office-frames`, laid over `#view`.
- **Frame and page.** The frame is of the same origin and calls nothing in Rust itself. Bytes and files are made anew inside it, because an editor only accepts the kinds of its own page. `ofWire` gives Helium its own keys, tells the lock that someone is there, sends links to the browser, and turns every download of the editor into Helium's own “save as”.
- **What a file may do.** Nothing in it runs. Linked pictures are not fetched. Fonts are not looked for online. The policy of the page is unchanged.
- **Citations.** `word.mjs` finds the fields, `Cite.render` gives every text and the list at once, and only what differs is written. Those changes are not recorded as tracked changes. A list keeps what was written before and after it.
- **Locking, updating, restoring** save and close every open file first (`ofEnd`).
- **“Open with”.** The Windows setup writes only `OpenWithProgids` (`installer/hooks.nsh`), and the Mac bundle lists the kinds with rank `Alternate`, so Helium is offered and never becomes the default. Files reach `office::arrive` as arguments, from a second start (single instance) or as an event on a Mac; the page fetches them once it is ready.
- **Spreadsheets.** `cells.mjs` works the same way as `word.mjs`. The pages to print are laid out by the editor as HTML; `ofPrintPages` puts them in a shadow root (their styles cannot reach Helium) and prints them like everything else. `.xls` is only ever read: `ofOldBook` makes an .xlsx in a hidden frame. What an editor works out beside the page runs in workers from `web/vendor/office/c/`.
- **Options.** An option left out of the editors' `update()` goes back to its default, so `word.mjs` and `cells.mjs` send all of them each time. Without that, a change of the look took away the Helium tab and brought back Share.
- **Drawing a page (3.7.4, decision 076).** Each key lays the document out again; `patchPage` in `office/src/calm.mjs` then compares the new layout of a page with the one on the screen. Equal blocks stay, moved ones get a new `top`, only changed ones are drawn. It says no, and the page is drawn in full as before, for line numbers, revisions, a new theme or page size, and after a header or note was written on the page. Headers and footers follow at once when they or the number of pages changed, else in the next pause; printing never waits for that. `slot.view` holds the layout a page was drawn from and goes with the page.
- **Laying out (3.8.1, decision 081).** `shaped` in `office/src/shape.mjs` stands before the editor's own layout. When exactly one plain paragraph changed, in the text or in a cell of a table, it is laid out alone, before and after; if it has as many lines, each as high, the last layout is taken with the new lines in it. Its old lines must be the ones that stand on the page, and tables that fit their columns to the text must come out as wide. Everything else (floating things, footnotes, frames, turned text, a footer that grew) goes the editor's own way. It keeps the last layout with its blocks, one for each open document, and nothing more. `patchLines` then draws only the changed lines of a paragraph.
- **Scrolling (3.8.1).** The status bar, the caret and the labels are only looked at again when the page, the number of pages, the layout or the language changed.
- **A frame made ready (3.8.1).** `ofSpare(kind)` keeps one empty `office.html` in `#office-frames` (`.of-spare`, hidden, not reached by Tab) and lets it read the program of that kind (`Office.ready`). It is made when the list of files is shown, or a file is pointed at; `ofTakeFrame` gives it to the next file. It holds nothing of the user's, and goes after two minutes, when the section is left, and when Helium is locked.
- **The caret (3.8.1).** `glide` moves the caret to its next place within a line in 80 ms with one animation of the web view (`transform` only). `data-still` on the frame's page, set by `ofLook` from the Motion setting, turns it off.
- **What waits (3.7.4).** `calm()` brings the ribbon up to date 0.14 s after the last key (slides 0.3 s, never in a drag, at the latest every 1.2 s, 0.03 s after a press of the mouse). The caret, the page and the frame around a cell or box never wait. One timer for each editor, gone after it ran; it does nothing once the editor is gone.
- **Packing a workbook (3.7.4).** `office/src/pack.mjs` packs the parts with the web view's `CompressionStream` in pieces of 256 KB and lets keys through between them; the editor's own writer then only puts the file together. Without `CompressionStream` everything is as before.
- **Helium's own list (3.7.4).** The size and date of a file go into Helium's data 20 s after a save, and at once when the file is closed, another section is shown or the window is left (`ofNote`, `ofNoted`): writing them means writing all of Helium's data. The file itself is on the disk by then; only the size shown in a list could be old after a crash.
- **The background (3.7.4).** `wallFront()` is false while `body.of-open` is set: under an open file a living background or film stands still.
- **More in 3.8** (`56c-office-more.js`). Read aloud and Dictate use the same engines as the rest of Helium; the adapters say what to read (`aloud`) and take the words (`dictated`). Focus sets `data-calm` on the editors, which hide their own bars (slides: their `fullScreen` ribbon). `place`/`backTo` keep where you were in the Library item. A template is a Library item with `template: true`. The caret of documents has a colour of its own: before, it took the colour of the text around the page (two more mends, 27 in all; 38 since 3.8.1).
- **Second screen.** The editor calls `window.open`, which `ofWire` answers with a stand-in for a Tauri window. The window has no capability, only opens Helium's own page, and closes with the show.

## R (3.6.0, decisions 061 and 062)
`web/rtalk.js` (pure, tested) takes apart what R prints, finds statements and reads R Markdown. `53-r.js` is the one engine,
`53b-r-bench.js` the page, `53c-r-panes.js` what is beside the scripts, `53d-r-report.js` reports. In Rust `rbox.rs` serves the
built-in R and `rproc.rs` runs the one on the computer. `src-tauri/r/helium.R` is loaded into both.

```mermaid
flowchart LR
  subgraph Page["Helium's page"]
    bench["53b/53c/53d: page, panes, reports"] --> rx["rx (53-r.js): queue, questions, plots"]
    rx --> talk["rtalk.js: text and messages"]
  end
  subgraph Frame["frame heliumr:, its own policy, sandbox"]
    fjs["frame.js"] --> w["worker: webR + helium.R"]
  end
  subgraph Rust
    rbox["rbox.rs: heliumr:, packages, files, stop"]
    rproc["rproc.rs: find, consent, stdin and stdout"]
  end
  rx <-- "postMessage" --> fjs
  w -- "/webr, /repo, /app/stop" --> rbox
  rbox -- "only when allowed" --> site[(repo.r-wasm.org)]
  rbox --> disk[(data/r/packages, data/r/files)]
  rx <-- "commands, event r-out" --> rproc
  rproc --> R["R on the computer: serve.R + helium.R"]
```

**How they speak.** The page sends one line at a time, a call to the helper (`.hw$run(code, id, …)`). R answers with plain text and
with messages: `\001{json}\002`. A question carries a number, and its answer the same one. Plots come as PNG bytes in hex; the
helper keeps R's own recording, so a plot can be drawn again at another size or saved as SVG or PDF.

```mermaid
stateDiagram-v2
  [*] --> off
  off --> starting: the page is opened, or Start
  starting --> ready: the helper says hello
  starting --> failed: an error, a No, or a minute without an answer
  ready --> busy: a run
  busy --> ready: done, or Stop was heard
  busy --> starting: Stop was not heard in 3 s (the variables from before come back)
  ready --> off: Restart, or the other kind of R
  busy --> failed: R ended by itself
  failed --> starting: Start
```

```mermaid
sequenceDiagram
  participant P as Page (rx)
  participant F as frame.js
  participant W as R's worker
  participant B as rbox.rs
  P->>B: read the sheets and files a run needs
  P->>F: put(files), call(.hw$run)
  F->>W: evalR
  loop while it works, every 250 ms
    W->>B: /app/stop/n
    B-->>W: 0
  end
  W-->>F: text, src, warn, plot
  F-->>P: out (every 40 ms, one piece)
  P->>B: r_box_stop(n)
  B-->>W: 1
  W->>W: interrupt, as by Ctrl+C
  W-->>P: kept, done(ok: false)
```

**Ownership.** `rx` is the one R. `rx.turn` goes up with every start, and what an older one still sends is dropped. The frame stays
for the life of the page, its worker does not. At most 40 plots (blob addresses, let go when they leave the list), 300 lines of
history, 1,250 blocks in the console, 12 tabs, 4 million letters a run. The page's editor goes when you leave the page; the text
models go with their tabs. In `rproc.rs` each session owns its program, a thread for each of its outputs, one waiting thread and a
temporary folder; `stop(None)` runs when Helium closes, the workspace is locked or the page loads again.

**What R may do.** The built-in one: load from `heliumr:`, nothing else (tested in the app: a web address, Helium's commands and
the page are all refused). The one on the computer: whatever a program can, after a yes in a window of the system.

## Frontend structure

`web/app.js` is generated by `scripts/build-web.mjs`, which joins `web/src/NN-name.js` in order.
The parts share one function scope (decision 004), so they are source files split by feature,
not yet modules with explicit imports. `90-clock-wiring.js` must sort last: it wires every
feature and closes the scope. `player.js` is the separate player window's own script. `vendor/pdfjs/` is pdf.js, used by `40-pdf.js` (and by `41-vault.js` for vault PDFs). `traits.js`, `seqid.js` (Sequence ID), `seqformats.js` and `genetools.js` (Gene forensics) are pure scripts like `remind.js`, `export.js`, `calc.js`, `srs.js`, `refs.js`, `recurrence.js`, `ics.js`, `fidget.js`, `pet.js`, `g2048.js`, `games.js`, `games2.js` and `sheet.js` are separate
scripts with no page dependencies, which is what lets Node unit-test them.

## Files dropped anywhere (3.0.1-alpha.4, decision 037)

```mermaid
sequenceDiagram
  participant U as You
  participant P as App page (19-drop-anywhere.js)
  participant R as Rust (library.rs, main.rs site_drop)
  participant S as A site page (Watch, Lab › Online, Library › Browser, reader)
  U->>P: drop files on any section
  alt a section's own target takes it (notes wall, Library, Sequence ID, Lab sequence box…)
    P->>P: that target handles it (and may keep a Library copy too)
  else anywhere else
    P->>R: library_save (≤ 8 MB) or library_upload_begin / _part ×n / _end
    R-->>P: { file, name, ext, size }
    P->>P: Library item on its shelf, on the Desktop, an icon too
  end
  U->>S: drop files on a site page
  S->>R: Tauri's drag-drop handler (paths)
  R->>R: library::import(paths)
  R-->>P: event library-dropped { items, skipped }
  P->>P: Library items, a toast
```

Ownership: the page keeps one veil element and one timer; uploads in progress are held in Rust
(`library::UPLOADS`, at most 16, each a part file) and end on the last part, an error (abort) or
the next start (`clean_incoming`).

## Ambient sound (3.0.1-alpha.6, decision 041)

`web/ambient.js` is pure and makes the sample buffers; `web/src/68-ambient.js` builds the Web Audio
graph and plays them. No files, no network.

Each sound is **two or three looping stereo layers**, each channel from a different seed, at
lengths that share no factors — 13, 15, 17, 19 and 21 seconds — so the sound as a whole does not
come round again for minutes. Layers start 1.7 s apart from one another so two sounds switched on
together do not begin in step. Beds are generated at 24 kHz (everything in them is below 12 kHz);
white noise alone is made at the device rate.

| Sound | Layers |
| --- | --- |
| Rain | pink hiss (HP 500, LP 11k) · brown body (LP 700) · ringing drops (HP 900) |
| Wind | brown through a bandpass moved by two LFOs at 0.037 and 0.061 Hz · a pink whistle on its own |
| Waves | brown (LP 900) into a gain driven by a `swell` **buffer** · pink foam (HP 1800) on a second swell |
| Fire | brown bed (LP 320) · quiet pink mid (BP 1100) · ringing crackles (HP 700) |
| White / pink / brown | the noise itself |

Nothing clips: `normalize` scales a buffer to a peak, `softLimit` scales only when it would clip.
Clipping was most of why these used to sound harsh.

The swell curves go through `ambControl`, which makes a **mono** buffer: a control signal is one
number over time. Memory while playing is 2.4 MB (pink, brown), 4.8 MB (white), 5.9 MB (wind),
8.2 MB (rain, fire) and 9.0 MB (waves) — about 41 MB with all seven on, freed as each is switched
off.

**Ownership.** `amb.nodes[id]` holds `{ gain, stop }` per sound; `stop()` stops and disconnects
every source and the gain. Switching a sound off fades it, pins the gain to an exact zero (a
`setTargetAtTime` ramp approaches zero without reaching it, so a switched-off sound would stay
faintly audible), deletes it from `amb.nodes`, and tears it down 450 ms later. Switching the last
one off calls `ambStop`, which closes the AudioContext so nothing holds the sound device.

**Nothing may hold on to the mix.** `ambMix()` cleans the saved settings and puts a **new** object
in their place on every call, so an object captured when the Widgets card was drawn stops being the
one the player reads as soon as anything else calls it — pressing Play does. Every handler on the
card asks for the mix when it runs. This was the bug where unticking a sound did nothing.

`scripts/ambient-preview.mjs` renders the sounds to .wav outside the app, for listening to a change
without building. It re-implements the filters above and must be kept in step with them.

## The main window, and why it is never the caller's (3.0.1-alpha.6, decision 040)

A site tab in Watch, Lab › Online or Library › Browser is a **child webview in the main window**
(watch.rs), not a window of its own. That has one consequence worth knowing before touching any
command that needs the window:

> From the moment the first site tab of a session exists, the main page is no longer its window's
> only webview. Tauri will not resolve a `tauri::WebviewWindow` **command argument** then, and
> `get_webview_window("main")` answers `None`.

So every command that needs the main window goes through one of two helpers in `main.rs`:

| Helper | Returns | For |
| --- | --- | --- |
| `main_window(app)` | `tauri::Window` via `get_window("main")` | anything the OS window owns: full screen, show, focus, minimise, theme, background, user attention |
| `main_webview(app)` | `tauri::Webview` via `get_webview("main")` | anything the page owns: running a script in it, the zoom |

Neither depends on who called, which also means a site tab cannot reach these by calling in: they
always act on `main`.

This was found because F11 had stopped working. `toggle_fullscreen` took a `WebviewWindow`
argument, and so did nothing after the first site tab; `lock_now`, `apply_settings`, `alarm_ring`,
`alarm_stop`, `show_main`, `quick_capture` and `quick_capture_done` used the `get_webview_window`
form and were dead the same way. The in-app check "The window commands still work once a site tab
exists" makes a tab and then calls every one of them.

## Full screen and Stage (3.0.1-alpha.6, decision 040)

```mermaid
stateDiagram-v2
  [*] --> Normal
  Normal --> Fullscreen: F11 / Settings / the pill
  Fullscreen --> Normal: F11 / the pill
  Normal --> Stage: T, the Stage button, double-click a video
  Fullscreen --> Stage: same (fsBefore = true)
  Stage --> Normal: Esc / T, when fsBefore was false
  Stage --> Fullscreen: Esc / T, when fsBefore was true
  note right of Fullscreen
    body.fullscreen: the bar stays, with the leave button in it (3.4)
    + fs-hide when Settings hides the bar: it slides down (fs-peek) at the
    top edge, and the leave button is in the corner
  end note
  note right of Stage
    body.stage (+ stage-watch / stage-video / stage-youtube)
    every bit of app chrome hidden, window full screen
    the pill hidden: Esc, T and the Stage bar are the way out
  end note
```

The page keeps `fsUI.on` (61-stage.js) in step with the window by reading the state **back** from
`set_fullscreen`, which returns what the window is actually in: a window manager may refuse, and
the page must not claim a full screen it did not get. `appFullscreenInit()` reads it once at
startup, because the window can be full screen before the page draws.

Entering Stage records `fsBefore` — whether full screen was already on — so leaving gives back what
it found rather than switching full screen off under someone who chose it with F11. Both Stage
paths do this: `watchStage` (60-watch.js) for a site tab, `stageEnter`/`stageLeave` (61-stage.js)
for a local video or the YouTube player.

A size change means the child webview has to be told where its box is now, so
`appFullscreenPaint` asks for a `watchSync()` on the next frame; the `ResizeObserver` on the tab's
box (watchUI.resize) catches the rest.

## Gene forensics (3.0.1-alpha.5, decision 038)

A fourth Lab section of molecular tools over one sequence. The arithmetic is all in
`web/genetools.js`, which is pure — no page, no network, no clock — and the pane file only draws
it. Nothing in this section contacts anything: it works with the machine offline.

```mermaid
flowchart LR
  subgraph page["Page (46c-lab-gene.js)"]
    S["geneSeqCard: one sequence box,\nshared by map, primers and guides"]
    M[Sequence map]
    P[Primers]
    G[CRISPR guides]
    A[Align]
    T[STR profiles]
  end
  subgraph pure["Pure (genetools.js) — Node-testable"]
    si["sites / digest\ncutters / nonCutters"]
    tm["tmNN (nearest neighbour)\nprimers / selfComp"]
    gd["guides (PAMS)"]
    al["align (NW / SW)"]
    st["parseProfile / compare\nmixture / rmp / parseFreqs"]
  end
  subgraph existing["Already there"]
    lc["LabCalc.orfs, clean, composition"]
    sf["SeqFormats (file reading)"]
  end
  S --> sf
  M --> si
  M --> lc
  P --> tm
  G --> gd
  A --> al
  T --> st
```

**What owns what.** `geneUI` (one object in `46c-lab-gene.js`) holds the sequence, the chosen
enzymes and each pane's inputs, for the session only — nothing here is written to the data file, so
there is nothing to migrate (decision 038). Each pane builds its own `paint()` closure over one
`out` element and redraws into it; the sequence box debounces typing by 250 ms and the pending
timer checks `isConnected` before painting, so a redraw in between does nothing.

**Where the memory goes.** Everything except alignment is linear in the sequence length. Alignment
is a matrix of n × m cells, 5 bytes each (an `Int32Array` of scores and a `Uint8Array` of
directions), so it is capped at `MAX_ALIGN` = 2,000 bases a side: about 20 MB held for the moment
the traceback takes, then released. Over the cap it refuses and says so rather than filling memory.
Tables are capped too: 500 cut sites listed, 200 guides, 10 primer pairs, 60 gel bands, 60 ORFs.

**What it is checked against.** `test/genetools.test.js` compares the restriction positions (36
enzymes, linear and circular), the melting temperatures and the global alignment scores against
Biopython's own answers for the same sequences, held in `test/fixtures/genetools-biopython.json`
and regenerated by `test/fixtures/make-genetools-biopython.py`. They agree to the digit.

**What it does not claim.** None of it is validated for casework. The STR tool holds no allele
frequencies and shows no match probability until the user supplies a frequency table, because the
figure depends entirely on which population the table is for; it names every locus it had to leave
out. The CRISPR pane says on the page that a guide unique in the given sequence can still have
off-targets in the genome.

## Checking the NCBI connection (3.0.1-alpha.5)

Whether BLAST can be reached cannot be answered by reading the app's code: it depends on the
machine's DNS and TLS, on whatever proxy or firewall is in front of it, and on NCBI. So
`seqid::blast_check` tries each step for real and reports it:

| Step | What it proves |
| --- | --- |
| GET `Blast.cgi?CMD=Info` | DNS, TLS and that nothing in between is blocking the host |
| `blast_put` of a 300-base *E. coli* 16S fragment | the form, the reply parser, and that NCBI accepts a query |
| one `blast_status` poll | the identifier was accepted and the status reply parses (WAITING is a pass) |
| `taxonomy` for taxid 562 | the other host, `eutils.ncbi.nlm.nih.gov`, which fills in the lineage beside each hit |

It never errs: a failure is a step with `ok: false` and a sentence on what to do, because the point
is to report rather than to stop. It does not wait for the search to finish — that takes minutes
and proves nothing more; reading a finished result is covered by the e2e suite against the
stand-in server. The report is kept in `seqUI.check` as data, never as nodes, and drawn fresh by
`seqCheckCard` on each render.

## Updates (3.2.0, decision 047)

```mermaid
sequenceDiagram
  participant P as Page (73-updates.js)
  participant U as updates.rs
  participant G as GitHub releases
  participant S as Windows setup / file swap
  P->>U: update_check (button, or once a day if allowed)
  U->>G: latest.json (https only)
  G-->>U: version, notes, address and signature per system
  alt not newer, unreadable, or an address outside the project
    U-->>P: null, or a sentence to show
  else newer
    U-->>P: version, notes (shown as text)
    P->>U: update_download
    U->>G: the file
    U-->>P: update-progress { got, total }
    U->>U: signature, key and signed version must match
    U->>U: updates/update.bin
    P->>P: save everything
    P->>U: update_install
    U->>U: safety backup, then update-started.json
    U->>S: checked again, then installed
    S-->>P: Helium opens, update_finished says how it went
  end
```

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> checking: button
  checking --> idle: newest, or an error
  checking --> found: newer version
  found --> downloading: Update
  downloading --> found: Stop, an error, or a bad signature
  downloading --> ready: checked and on disk
  ready --> installing: Restart and update
  installing --> found: refused or failed (Helium is as it was)
  installing --> [*]: Helium closes
```

`Updates` (in `AppState`) owns the version found, the one downloaded, and a closure that stops the running
download. Its locks guard a swap of a value and are never held across an `await` or together. The download runs
as one task of Tauri's runtime; stopping it aborts the task, which drops its connection and its buffer. The file
is held in memory only while it is downloaded and while it is installed. On Windows the plugin ends the process
itself, so `leaving()` (the vault, language servers, the assistants' door, the YouTube re-route) is handed to it
as well as to Tauri's exit event.

The Windows setup has two extra steps (`src-tauri/installer/hooks.nsh`): `helium-mcp.exe` and `luau-lsp.exe` are
renamed before the new ones are written, because Windows does not overwrite a running program's file.

## Projects (3.1.0-alpha.1, decisions 042 and 043)

```mermaid
flowchart LR
  subgraph Page["App page (one thread)"]
    SH["06b-projects.js<br/>sections, project on show, rows"]
    BO["06-boards.js"]
    DO["06c-docs.js<br/>columns, cards, tree"]
    ED["06d-page-editor.js"]
    OB["06e-overview-backlog.js"]
    RM["06f-roadmap.js"]
    PU["pages.js (pure, tested in Node)<br/>repair, tree, columns, sorting, dates"]
    RT["05-rich-text.js sanitize(…, { pages })"]
  end
  subgraph Rust
    ST["storage.rs schema 9"]
    DM["docmedia.rs save, tidy"]
    LF["lockfiles.rs seal and serve"]
    SE["search.rs kind page"]
  end
  SH --> BO & DO & OB & RM
  DO --> ED --> RT
  SH & DO & OB & RM --> PU
  ED -- "doc_media_save (raw bytes)" --> DM --> LF --> F[("doc-media/")]
  Page -- "save_data" --> ST --> J[("calendar-data.json")]
  ST --> SE
  ED -- "img: heliumfile:/doc-media/…" --> LF
```

```mermaid
erDiagram
  WORKSPACE ||--o{ BOARD : has
  WORKSPACE ||--|{ DOC_COLUMN : has
  WORKSPACE ||--o{ PAGE : "ws"
  WORKSPACE ||--o{ MILESTONE_EVENT : "roadmap"
  DOC_COLUMN ||--o{ PAGE : "column, order"
  PAGE |o--o{ PAGE : "parent, pos"
  PAGE }o--o{ CARD : "cards"
  MILESTONE_EVENT |o--o{ CARD : "milestone"
  BOARD ||--o{ CARD : "board, list"
  PAGE }o--o{ PICTURE_FILE : "banner, data-file"
```

```mermaid
sequenceDiagram
  participant U as You
  participant E as Page editor
  participant D as docmedia.rs
  participant S as save()
  U->>E: paste or drop a picture
  E->>E: shrink if over 2400 px (not GIF)
  E->>D: bytes
  alt not a picture, over 25 MB, read-only, disk full
    D-->>E: a plain sentence, shown as a toast, the page is unchanged
  else
    D->>D: ending from the first bytes, atomic write (sealed if the lock is on)
    D-->>E: "1797….png"
    E->>E: insert <img data-file>, then give it its address on screen
    E->>S: sanitize(html): only the name is kept
  end
```

A picture's life: in use → (no page names it at start-up) → `.unused/` → back in use, or deleted after 60 days.

- **Ownership.** `state.pages` and `state.workspaces` own the data. `pgUI`, `blUI`, `rmUI` and `prShown` are
  memory only (what is open, filters, how far a long list is unfolded). The editor owns one timer
  (`pgUI.outT`), cleared by `pgLeave()` whenever the page, section or mode changes; its listeners are on its
  own elements and go with them. Rust keeps no state for pictures.
- **Long lists** draw 100 rows and a "Show 100 more" button, in columns, the tree and the Backlog.
- **Drawing over nothing stale.** After an undo every page is a new object, so the editor's handlers look the
  page up by id (`now()`) rather than holding on to the one it was drawn with.
- **A dialog that writes into text being edited** passes `stay: true` to `askName`, which skips the usual
  redraw: a redraw would replace the text's element and the caret with it.

### The sheet (3.7.0, decision 066)
Everything that is read or written lies on one sheet. `05c-paper.js` builds its parts, `paper.css` draws it, and who uses it supplies the text.

```mermaid
flowchart LR
  subgraph pure["Pure, tested in Node"]
    PJ["paper.js: covers, icons, marks, time to read"]
    PT["painted.js: strokes of the paintings"]
    MD["markdown.js: Markdown to HTML"]
    PG["pages.js: toShare, fromShare"]
  end
  PE["06d page editor"] --> S["05c-paper.js: the sheet"]
  DE["26 document editor"] --> S
  RD["18 readers: md, txt, epub"] --> S
  S --> PJ
  S --> PA["05d-painted.js: paints on a canvas"] --> PT
  RD --> MD
  RR["R reports, Quick Look"] --> MD
  SH["06g page share"] --> PG
  SH --> PA
  SH --> F["48-share.js: the file"]
```

- **Who owns what.** A page or document owns `cover`, `icon` and `marks`; the look belongs to the settings. The sheet holds no data: `paperTop` and
  `paperMarks` are given functions to read and to change it.
- **Following the reading** (`paperFollow`) is one listener of the pane, one frame at a time. The ribbons are drawn again by a `ResizeObserver`
  of the text, which disconnects itself when the sheet has left the page.
- **One small window** at a time (`paperPop`); its two listeners on the document go with it.
- **Text from outside** is cleaned by `sanitize` before it is put in. `markdown.js` escapes first and makes only its own tags.

**Sending a page.** `Pages.toShare` makes the copy that leaves (new ids, no cards or bookmarks, links to pages that do not come along become plain
words), `pgPack` adds the pictures up to 30 MB, `Pages.fromShare` makes pages of this Helium out of what arrives, and `docmedia.rs` looks at every
picture and names it anew.

## Internet's browser bar, pop-ups and downloads (3.3.1, decision 049)
`60b-browser-bar.js` (page) and `watch.rs` (Rust). The page cannot read a tab; it hears about it.

```mermaid
sequenceDiagram
  participant S as Site in a tab
  participant R as watch.rs
  participant P as Page (60b-browser-bar.js)
  participant L as Library
  P->>R: watch_go(label, address) / watch_step(back, forward, reload, stop)
  R-->>P: watch-page {label, url, title?, loading?}
  S->>R: a clicked link that asks for a new window (/open? signal, top page only)
  R-->>P: watch-popup {link: true}
  P->>P: a new open tab
  S->>R: window.open, or a link in a frame (on_new_window)
  R-->>S: refused, the page stays where it is
  R-->>P: watch-popup {link: false}
  alt the site may open pop-ups (settings.prefs.popupSites)
    P->>P: a new tab, behind, at most one per 1.5 s
  else
    P->>P: "1 pop-up blocked" in the bar
  end
  S->>R: a file
  R->>R: savefile.rs: a safe name, a free name, a program?
  alt PDF, EPUB or text
    R->>L: library::import
    R-->>P: reader-saved
  else a program (.exe, .msi, .dmg, .sh…)
    R-->>S: refused for now
    R-->>P: watch-download (ask)
    P->>R: watch_download_allow: once, this address
  else anything else
    R->>R: the Downloads folder
    R-->>P: watch-download (a row in Downloads, with Show it)
  end
```
`savefile.rs` (3.5.0, decision 058) decides names: no path from a site is used, only its last part, without characters Windows
refuses, never a name Windows keeps for itself, at most 12 downloads a minute from one site.

- **Frames never navigate to the signal host.** On Windows wry runs page scripts in every frame, and a frame's
  navigation does not pass `on_navigation`. Until 3.3.0 a player in a frame sent itself to `helium-watch.invalid` as
  soon as it was heard and showed "can't reach this page". A frame now posts its keys to the top page. A unit test
  (`only_the_top_page_ever_navigates_to_signal`) holds this.
- **Open tabs** (`tabUI.temps`) live in memory only; saved sites are in `settings.prefs.watch`.
- On Linux all webviews of one profile share download events and the first one made (the keeper) is asked, so the
  keeper has the same `download_rule` as the tabs.

## Downloads (3.3.1)
`28b-downloads.js` keeps one list (`settings.downloads`, the last 40) for the box, the rows in Library › Online and
the browser bar. `online.rs download` tries links in turn: PMC's cloud copy (`pmc_versions` reads the listing), the
result's own link, then the other free PDFs any source gave (`otherUrls`), at most six. Each has 15 minutes in all
and 20 seconds to connect, answer, or send the next piece. The file is checked by its first bytes before it is kept.
`download-progress` events carry `{id, got, total}`. Stop sets a flag the reading loop looks at.

## Split view (3.3.1, decision 050)
```mermaid
flowchart LR
  subgraph W[Main window: the host page]
    D[(state: all data)]
    T[timers, reminders, undo, file, assistants, music]
    S[74-split.js]
    subgraph F1[frame p1: index.html#pane=p1]
      A[75-pane.js + one section]
    end
    subgraph F2[frame p2]
      B[75-pane.js + one section]
    end
  end
  A -- "saved(refs, place)" --> S
  S -- "adopt(refs)" --> B
  S --> D
  D --> T
  A -- "run(name): undo, search, widgets, alarms…" --> S
  F1 -. Tauri bridge of the host .-> R[Rust]
```

- **A part is this same page in a same-origin frame.** `PANE` (00-core.js) is its id, or null. A part loads no data
  file, writes none, and starts no timers: `wireWindow()` (90-clock-wiring.js) is what only the host does.
- **Data is shared by reference** (`SPLIT_SHARED`). `save()` in a part hands its references to the host, which saves
  and calls `adopt` in the others. A part redraws 160 ms later, or when typing, a dialog, a drag or a player is over.
- **Lifetimes.** `splitStop` stops a part (editors, tabs, PDF, Tauri listeners through `calendarAPI.letGo`) before its
  frame is removed. Objects a part made would keep its whole page in memory, so `splitReown` then copies the shared
  data into the host's own objects.
- **Web pages** are placed at the part's box plus the frame's offset (`heliumHost.offset`), and give way while the host
  shows something or moves the parts. Open web tabs change hands with the page that shows them (`watchHandOver`).
- **Private** covers the parts under the same veil, before it lifts.
- The rules of layouts, dividers and edges are in `web/splits.js` (pure, tested).

```mermaid
stateDiagram-v2
  [*] --> Whole
  Whole --> Dragging: a section dragged 7 px
  Dragging --> Whole: Escape, or dropped in the middle
  Dragging --> Split: dropped at an edge or on a box
  Whole --> Split: the split button, a saved layout, Ctrl + backslash
  Split --> Split: resize, swap, change a section, another layout
  Split --> Whole: a section pressed at the top, or one part left
```

## The Desktop's Dock and chosen icons (3.3.1)
`44b-desk-dock.js`: `deskFace(it)` draws an icon (yours, then the program's, then a letter) for the Desktop, folders
and the Dock. `dockGrow` keeps one animation frame at most and works from where the icons rest. Nothing runs when the
Dock is off or motion is reduced.

## Looks and the wall (3.3.2 to 3.6.0, decisions 051, 054, 056 and 063)
`76-looks.js` and `web/looks.css`, with the colours of the day in `web/wall.js` (pure, tested).

```mermaid
flowchart LR
  bg[(settings.prefs.deskBg)] --> media["#wall: a picture, GIF or video as an element, or CSS"]
  bg --> base["base: what stands still (once)"]
  bg --> rows["rows: the aurora's curtains, or Night sky's gas"]
  media -- "video frame" --> paper
  base --> paper["paper: the wallpaper at the screen's size"]
  rows --> paper
  paper --> seen["seen: with your own blur"] --> soft["soft: 1/6 of the size, for behind glass"]
  seen --> back["back canvas in #wall: wallpaper, bars, sheet"]
  soft --> back
  seen --> cards["cards canvas inside .dt-wrap: the Desktop's panes"]
  soft --> cards
```

**Parts of a living wallpaper.** `base` holds what stands still and is drawn once for each size and colour. `rows` is a small
picture the moving part reads: for Aurora a row for each curtain, drawn every time; for Night sky its gas (3.5.0), drawn once. The
gas is read from two places that drift apart along the galaxy, 48 seconds each, one fading in while the other is set back: it flows
without end for the price of two reads. Under the sea keeps the water, the reef and the floor in `base`; light, fish, jellyfish and
plankton are worked out for each picture, and only near where they are. Lantern lake (3.6.0) keeps all that
stands above the water in `base` and asks for it twice, the second time upside down and bent by the waves. Its lanterns are worked out
once a picture in `Wall.lanterns` and handed over in fours by height, so that a point of the picture only looks at the fours that reach it.
Firefly meadow (3.6.0) keeps sky and woods in `base`; grass, fireflies and butterflies move. A glow in a grid of cells ends inside its cell
(`inside` in WALL_HEAD), or its square shows.

**Scenes with programs of their own (3.7.0, decision 065).** The large scenes (`76c` snow, `76d` lake; listed in
`76z-scenes.js`) are not part of the shared shader. The sunflower field (`76g`, decision 067) gets its picture from `web/painted.js`: painted once on a canvas in slices of a few milliseconds, sent to the card with a map of its strokes' directions, and moved along them. Each has two programs: `still` makes `base`, `moves` draws the rest.

```mermaid
stateDiagram-v2
  [*] --> Asked: wallPrograms(layer, kind)
  Asked --> Compiling: both handed to the driver
  Compiling --> Compiling: not ready, null; what was shown stays, asked again next frame
  Compiling --> Ready: linked; kept in this layer until it is thrown away
  Compiling --> Bad: failed; written to the log, Aurora is drawn instead
  Ready --> [*]: another scene, or the wallpaper is turned off
```

`KHR_parallel_shader_compile` lets the page ask whether the driver is done without waiting for it. The small pictures of the chooser
(`wallThumbsDraw`) are drawn one by one between frames by the same rule and kept for as long as Helium is open.

**Cities (3.7.0, decision 069).** `web/cities.js` paints Drammen, New York and (3.7.1) Damascus, as wide as the screen (1280 to 3840), and is also the script of
the worker it runs in. `76j-scene-cities.js` starts the worker, hands the pictures to the card and holds the shader for what moves.

```mermaid
sequenceDiagram
  participant W as wallPaper (page)
  participant C as cityFor / cityPaint
  participant K as worker cities.js
  participant G as graphics card
  W->>C: city, light by the hour, size
  alt this layer has it
    C-->>W: true, draw
  else painted already
    C->>G: textures (cityPut), the soft layer gets the 960 px copy
    C-->>W: true, draw
  else not yet
    C->>K: {id, mode, W, H}, one before it is stopped (terminate)
    C-->>W: false: what was shown stays
    K-->>C: picture, mask, lamps, mirror pictures, where smoke rises (handed over, not copied)
    C->>C: worker ends, the old painting is closed, a new drawing is asked for
  end
  Note over C,K: no OffscreenCanvas, or the worker fails: painted on the page, 7 ms at a time.<br/>If that fails too, Aurora is drawn (wallBad)
```

Who owns what: `city` holds at most one painting (about 45 MB at 3840 px, 12 MB at 1920) and one running painter. Choosing another background
lets both go (`cityDrop`). A layer owns its textures; `wallArtDrop` deletes them, and closing the layer gives back its whole context.
The colours come from `Cities.look`, not from `wall.js`, since painting and water must match; `wall.js` has near colours for where only CSS is possible.

**Places (3.7.1, decision 072).** `web/places.js` adds ten more to the same painter by `Cities.more(id, {paint, city, cells, sheet, pass})`: Painted night,
River lights, Hidden valley, Desert oasis, Sunflower mill, Firefly meadow, Lavender hills, Blossom garden, Rainy town and Wheat field. The worker loads
it together with `brushes.js` (strokes along a direction, cut off where the colour changes; `flow`, the map the shader moves the paint by). Their
shaders are put together in `76k-scene-places.js` by `sceneCity(id, shore, lights, falls, own, body)` from the cities' parts; what is their own
lies in `76e` (petals), `76f` (rain and puddles), `76h` (the river of the valley: the file keeps the name of the ocean it held in 3.7.0) and `76i`
(the oasis). Their plan and rules: `docs/LIVING-BACKGROUNDS.md`.

```mermaid
flowchart LR
  subgraph shared["shared painters in places.js"]
    townHouse["townHouse: a house in true perspective"]
    dashes["dashes, ribbon, dashWay: a sky of separate strokes"]
    cushions["cushions, crown: trees leaf by leaf"]
    cypress
    wisps["wisps: thin clouds"]
  end
  townHouse --> rain & priver
  dashes --> pnight & priver & plavender & pmill
  cushions --> meadow & plavender & blossom
  wisps --> valley & meadow & blossom & rain
  cypress --> plavender
```

A picture somebody likes must not change because something was added to it: what was added later throws dice of its own (`ownDice`).

**What passes by (3.7.1, decision 070).** Boats, an airship, a flag, a kite, lanterns and a cat's tail are small pictures on one sheet (`CELLS`, painted
with the city, sent with colours already times their alpha). `Cities.passers(id, mode, t)` works out once a drawing where each is: up to 8 pictures
and 24 birds, as uniforms. The shader's `pass()` looks a point up in the pictures it lies in, draws a ship's mirror image and wake on the water, bends
the flag and the kite's tail, and hides all of it behind what stands in front (mask 0). Cars on a bridge are a formula of their own city
(`traffic`). Everything is back where it was after `ROUND` (80) seconds. All waves come round an even number of times, so that a film of 40
seconds in which only boats and the airship go twice as fast (`haste`) has no visible end.

**Rules of the painted places (3.7.2).** Paint flows only in the sky (mask .94 and up) and in water (.4), so nothing that is built can move; the sky
takes 24 seconds for what the water does in 9. `calmSky` is the soft sky of River lights, Lavender hills and Wheat field; sun, moon and stars are
left out of the flow. How a thing passes by has two new kinds: 14, a tail that bends in one wave from its root (`tail_`, and `Cities.tail` for the outline
that is tested), and 16, a mirror image that lies on the water by itself in brush strokes. A line of animals keeps one picture per load and per step.
The cat of Painted night breathes in the shader (`cat_`), within her own outline.

**The voice of Read aloud on Windows (3.7.1, decision 073).** The page asks for one sentence at a time (`aloud_say`), gets a WAV from Windows' own newer
speech engine and plays it like any other sound. The sentence being read and the next one are kept, never more. Pause and Stop act on that
sound. On macOS and Linux `aloud_voices` is empty and the web view speaks as before.

```mermaid
sequenceDiagram
  participant P as 65-read-aloud.js
  participant A as aloud.rs
  participant W as Windows.Media.SpeechSynthesis
  P->>A: aloud_voices
  A-->>P: installed voices, none: the web view speaks
  loop each sentence (at most 220 characters)
    P->>A: aloud_say(text, voice, rate) for this one and the next
    A->>W: SynthesizeTextToStreamAsync
    W-->>A: WAV
    A-->>P: bytes, an address for them is made, and taken back when the sentence ends
    P->>P: play, ended: the next one
  end
  alt it fails, or a sound does not go on for 5 s
    P->>P: the web view speaks from this sentence on
  end
```

**Two canvases.** `back` is behind the page and does not move. `cards` lies in the scrolled Desktop, is a little taller than what
is seen, and is scrolled by the browser together with the words, so a pane cannot come apart from them. What is seen through a
pane follows one frame later. Contexts cannot share textures, so each makes the wallpaper it needs: `cards` a small one, unless
the glass is clear.

**One quad for each pane.** The shader runs only where there is a pane (and its shadow). Before 3.4.1 every pixel of the window
was tested against every pane.

| Look | Background | Panes |
|---|---|---|
| Helium (stored as `current`) | on the Desktop only | `styles.css`; the canvas only for a living wallpaper |
| Glass | whole window | the canvas gives the soft picture, CSS the tint and rim |
| Water | whole window | drawn by the canvas; the elements hold only the words |

- **Body classes**: `look-g` (Glass or Water), `look-glass`, `look-water`, `look-clear|balanced|frosted`, `wall-on`, `sheet` (every
  section but the Desktop lies on one pane, `#view`), `wall-soft` (the wallpaper has no fine detail, so controls on it need no
  blur) and `wall-gl` while the canvases draw the panes. Without `wall-gl`, both looks are plain CSS (`backdrop-filter`): no WebGL,
  or a GIF, which cannot be read frame by frame.
- **When it draws**: on a change (`wallLater`), on a scroll (`'scroll'`: nothing is measured again), and for a moving background on
  the screen's own frames, up to 60 a second (`WALL_STEPS`; 3.6.0). `wallMoves()` decides the last: a wallpaper that moves is on the page, the window is not
  minimised, Stage and the lock screen do not cover it, motion is allowed. Since 3.4.2 nothing the user does makes it wait: not a
  scroll, a bounce, a press, an open panel or window, or another program's window in front. Outside the Desktop it is
  drawn up to 30 times a second, behind another window 20. The panes are measured after a change to the page and four times a second,
  no longer for every picture. Until 3.4.1 it waited during a scroll and for 0.45 s after a press, to leave
  that time to the scroll. Since the panes became cheap to draw (3.4.1) that is no longer needed, and the stopping was easy to see.
- **Slow computers** (`wallPace`, 3.7.1, decision 071): 60 drawings are looked at. If more than 35% came 13 ms late and the graphics card worked
  more than 35% of the time on them, it goes down a step of `WALL_STEPS`: first fewer pixels (3840, 2560, 1920 wide, sharpened when they are made
  larger, `WALL_COPY`), and only then 30 drawings a second. Nothing is judged in the first four seconds. A step up is tried after ten seconds,
  then after twice as long, at most two minutes. Smooth asks for the fast graphics card, Save power for the other.
  Drawings within 0.16 s of a scroll or 0.45 s of a press (`wall.busy`), or behind another window, do not count.
- **looks.css** groups every surface of `styles.css` and shapes each group once per look, from variables (`--c-fill`, `--c-edge`,
  `--c-r`…). A new surface has to join a group: `test/looks.test.js` fails otherwise.
- **Lifetimes**: `wall` owns both layers, the media element, one frame, one timer. `wallClose()` loses the contexts on purpose, so
  their memory goes at once; `wallUnmedia()` empties the video, which lets go of the file and the decoder. A lost context (driver
  reset) falls back to CSS and starts again when it is restored.

```mermaid
stateDiagram-v2
  [*] --> Off
  Off --> Plain: a GIF, or no WebGL
  Off --> Drawing: Glass, Water, or a living wallpaper
  Drawing --> Still: nothing moves
  Still --> Drawing: a scroll, a resize, something redrawn
  Drawing --> Waiting: minimised, or covered by Stage
  Waiting --> Drawing: seen again
  Drawing --> Plain: the context is lost
  Plain --> Off: Helium
  Still --> Off: Helium
```

## How things move (3.3.2)
`77-feel.js`. Scroll bars: `.sb-on` on what is scrolled, for 0.9 s, or while the pointer is within 16 px of its edge. The
bounce is a transform on the scrolled box itself, cut off at the box's own edge, and is off on macOS, which has its own. One spring
(`feel.bounce`) does all of it: the wheel's leftover movement sets where it is pulled to, a fast scroll that reaches the end gives it
speed, a drag holds it. Nothing restarts it, so it cannot jump. A switch whose page is drawn again while it moves goes on in the new
one (`wireSwitches`).
Dialogs grow from `--from-x/-y`, set by the last press and cleared 0.7 s later.

**Dragging the background (3.4, `77b-grab.js`)**: `grab.now` is the one drag or glide there can be. A press counts only on
background: `grabHolder` walks up from what was pressed and stops at text, a control or anything with a surface of its own.
The listeners go when the button does, the glide's frame at the next press, wheel or key. Selecting by dragging needs Shift
while it is on. The same file slides the highlight in a row of buttons.

## Cards placed by hand (3.3.2)
`78-free-cards.js` and `web/cardgrid.js` (pure, tested: nothing ever overlaps, places are whole units inside 12 columns). The
first drag reads the places from the screen, so nothing jumps. A drag works on a copy of the places; Escape drops it.
A card is `.hd-head`, `.hd-body` and `.hd-grip`. Only `.hd-body` scrolls (3.7.0), so the handles stay; `freeEdges` marks with one
`ResizeObserver` for all cards where there is more, and lets the one before go when the Desktop is drawn anew.

```mermaid
sequenceDiagram
  participant P as Pointer
  participant F as 78-free-cards.js
  participant G as cardgrid.js
  participant S as state.desktop.look
  P->>F: press on a card's top line, moved 6 px
  F->>G: fromBoxes(what is on the screen) (first time)
  loop each frame
    P->>F: move
    F->>G: move(base, card, column, row)
    G-->>F: places, the others pushed down
    F->>F: the others glide, the marker shows the place
  end
  alt let go
    F->>S: free: true, place, saved, one undo step
  else Escape
    F->>F: back to the copy
  end
```

## The Dock, continued (3.3.2)
- `dockDrag` follows one press: along the bar it changes the order; above it a section becomes a split-view drag
  (`splitDragStart`) and one of your own things comes off.
- `dockEdgeShow` makes a Dock when the pointer has rested at the bottom edge for 170 ms and removes it when it leaves, so there
  is nothing to keep up to date in the other sections.
- `dockFan` is one box (`fanBox`) with its three listeners, all removed in `fanClose`.

## Control Centre, Mission Control, Quick Look (3.3.2, decision 052)
- `79-control-centre.js` has no state of its own: each tile calls what its usual place calls. One timer and one music listener
  while it is open.
- `80-mission.js` keeps a copy of a section's markup when you leave it (`missionKeep`, from `setMode`), at most 2 MB and 6,000
  elements each, in memory only. A copy is shown in `<iframe sandbox="allow-same-origin">`: it can run no script.
  `missionForget` drops them when Private changes and when Helium locks. Internet and split view are never copied.
- `81-quick-look.js` finds what an element stands for (`QL_FROM`), draws it read-only and frees the PDF it opened when it moves
  on. It never writes: no reading position, no change.

## Programs' icons and Task Manager (3.3.2)
`launcher.rs`. On Windows `icon_of` asks for the icon's number in Windows' own icon lists and takes the 256-pixel picture (then
48, then 32), none of which has the shortcut arrow. `windows-sys` has no `IImageList`, so its `GetIcon` and `Release` are
called by their fixed place in the interface. `tidy_icon` cuts out a small icon that sits in a large empty picture and halves
it to 128 pixels. `launcher_icons` reads icons again, only for paths on the allowed list. `open_task_manager` starts a fixed
path; nothing from the page is part of it.

## Switches of the computer, and widgets (3.4, decision 055)

```mermaid
sequenceDiagram
  participant W as Control Centre / Widgets / a Desktop card
  participant J as 82-system.js
  participant R as system.rs (blocking thread)
  participant O as Windows / macOS
  W->>J: shown: sysWatch()
  loop every 4 s while something shows it
    J->>R: system_status, system_apps
    R->>O: read once
    R-->>J: values, null for what cannot be changed
    J->>W: drawn again where it stands (not while a slider is held)
  end
  W->>J: a switch or slider
  J->>R: system_set(what, value), at most every 70 ms
  alt refused
    R-->>J: why, in words
    J->>W: a message, the switch goes back at the next reading
  end
```

- `Kept` (in `AppState`) is all that lasts: the keep-awake thread, and which radios airplane mode turned off. Dropping it with
  the app ends keep awake. Radios stay as they are.
- **Blur and scrolling (3.7.2)**: `clip-path`, `mask`, `filter` or `opacity` on a box takes away the blur of what is see-through in it, since the browser then blurs only
  what is inside the box. The bounce (`77-feel.js`) cuts its box off with `clip-path`, so the tiles of the Control Centre lost theirs while it bounced. Now one
  sheet that does not scroll (`#cc-pop`, in Water its `::before`) has the blur, and `.cc-scroll` with the tiles moves over it. `#view` is not cut off while it holds blurred cards (`bounceClip`).
- `83-widget-faces.js` holds the list of widgets (`WIDGETS`) and which show (`widgetIds`). A clock's hands are CSS animations
  with a negative delay, so a clock has no timer.
- `web/quotes.js` (pure, tested) picks the line of the day. Each has a source, or none, which shows as "attributed".

## A game played large (3.7.0)
`gameLarge` (`32-pet-games.js`) moves the games' own card into a window over the page and leaves a placeholder of the same height, so the game that is
running is the same elements and timers; `gameSmall` puts it back. A `ResizeObserver` (one, disconnected on the way back) sets `zoom` on the board so
that it fills the room. Esc is heard before the page hears it, unless a card or a chess piece is picked up: that is put down first.

## The Widgets panel (3.5.0)
`83b-widget-edit.js`. The body is a grid with rows of 4 px. Each widget takes as many as it is high (`wgPack`), so cards of
different heights leave no holes. The number of columns follows the width: about one for each 205 px, at least two.

```mermaid
stateDiagram-v2
  [*] --> Shown
  Shown --> Editing: Edit
  Editing --> Dragging: a widget moves 5 px
  Dragging --> Editing: let go (order saved)
  Editing --> Sizing: its corner moves 3 px
  Sizing --> Editing: let go (size saved)
  Shown --> Widening: the panel's side
  Editing --> Widening: the panel's side
  Widening --> Shown: let go (width saved)
  Editing --> Shown: Done, or the panel is closed
```

- `wgEd.held` is set while something is held: the panel is not drawn again under a hand. The listeners are on the window and go with
  the button, also when the window loses the pointer.
- One `ResizeObserver` packs again when a card changes its height by itself. It is disconnected at each drawing.
- In Edit each card is `inert` inside a slot. **Some cards are kept from one drawing to the next (Games), so `widgetList` takes
  `inert` off again.**

## The weather card (3.5.0)
- `web/sky.js` (pure up to its painter): `scene` turns the forecast and the minute of the day into colours and what is in the sky,
  `summary` writes the sentence about the coming hours, `Painter` draws on a 2D canvas. Everything random comes from a number and
  the second, so nothing is kept between pictures except the cloud picture and the moon.
- `15b-weather.js` owns the one canvas (`wxSky`). It is taken along when the card is drawn again. It draws about 30 times a second
  only while the panel is open, the card is on the screen (`IntersectionObserver`) and motion is not reduced.
- Lightning gives at most two flashes in a second (a test holds this), below the three that can harm.
- `77c-glide.js` `glideRow(box)`: a row that is dragged, glides and springs back. The row moves inside a track that stays: moving
  the row itself would change how far the box can scroll.
- `weather_forecast` asks for more values since 3.5.0. If the service answers 400, the shorter list of 3.4 is asked for.
