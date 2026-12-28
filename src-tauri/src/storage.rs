//! The user's data file: loading with recovery, schema migration, and atomic saving.
//!
//! Layout inside the data folder:
//! - `calendar-data.json`: everything the user has made (events, boards, notes, library list…)
//! - `calendar-data.json.bak`: the save before the latest one
//! - `calendar-data.v<N>.backup.json`: a copy taken once, before migrating from schema N
//! - `calendar-data.corrupt-<ms>.json`: an unreadable file, kept aside instead of overwritten
//!
//! Ownership: callers hold `AppState::save_lock` around `save`, so one write runs at a time.

use serde_json::{json, Value};
use std::{fmt, fs, io::Write, path::Path};

/// Schema this build writes. History is in docs/DATA.md.
pub const SCHEMA_VERSION: u64 = 10;
pub const DATA_FILE: &str = "calendar-data.json";
const BAK_FILE: &str = "calendar-data.json.bak";
const TMP_FILE: &str = "calendar-data.json.tmp";

#[derive(Debug, PartialEq)]
pub enum StorageError {
    /// The file was written by a newer version of the app; saving over it could lose data.
    NewerVersion(u64),
    Io(String),
}
impl fmt::Display for StorageError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            StorageError::NewerVersion(v) => write!(
                f,
                "Your data was saved by a newer version of Helium Workspace (data version {v}). Update the app to change it; nothing has been overwritten."
            ),
            StorageError::Io(e) => write!(f, "Could not save your data: {e}"),
        }
    }
}

/// What `load` found
#[derive(Debug)]
pub struct Loaded {
    pub data: Value,
    /// True when the data file is sealed by the workspace lock and Helium is locked
    pub locked: bool,
    /// A plain-language message for the user when something unusual happened
    pub note: Option<String>,
    /// True when the file is from a newer app version: the app must not save
    pub read_only: bool,
}

fn empty() -> Value {
    json!({ "version": SCHEMA_VERSION, "events": [], "settings": {} })
}

fn version_of(data: &Value) -> u64 {
    data.get("version").and_then(Value::as_u64).unwrap_or(1)
}

/// Brings data from any older schema up to `SCHEMA_VERSION`. Idempotent: running it on current
/// data changes nothing. Returns the version it started from when a migration happened.
pub fn migrate(mut data: Value) -> Result<(Value, Option<u64>), StorageError> {
    let from = version_of(&data);
    if from > SCHEMA_VERSION {
        return Err(StorageError::NewerVersion(from));
    }
    let Some(obj) = data.as_object_mut() else {
        return Ok((empty(), Some(from)));
    };
    let mut ensure = |key: &str, default: Value| {
        let wrong_shape = match (&default, obj.get(key)) {
            (_, None) => true,
            (Value::Array(_), Some(v)) => !v.is_array(),
            (Value::Object(_), Some(v)) => !v.is_object(),
            _ => false,
        };
        if wrong_shape {
            obj.insert(key.to_string(), default);
        }
    };
    // 1..=3 were written without migration code; sections missing in older files are created
    // here. "categories" and "life" are left absent on purpose: the page fills in its starting
    // set (default categories, the first Life Note) when they are missing.
    ensure("events", json!([]));
    ensure("settings", json!({}));
    ensure("workspaces", json!([]));
    ensure("notes", json!([]));
    ensure("links", json!([]));
    // 4: alarms, online music links, weather and the library list became part of the file
    ensure("alarms", json!([]));
    ensure("online", json!([]));
    ensure(
        "weather",
        json!({ "places": [], "current": null, "cache": {} }),
    );
    ensure(
        "library",
        json!({ "items": [], "shelves": ["Books", "Journals & papers", "Documents", "Personal"], "trash": [] }),
    );
    // 5: standalone reminders ("remind me at 5pm to…")
    ensure("reminders", json!([]));
    // 6: drawing on the notes space
    ensure("strokes", json!([]));
    // 7: flashcards, the focus log, bookcases (library.cases), documents written in the app
    ensure("flash", json!({ "decks": [], "cards": [] }));
    ensure("focusLog", json!([]));
    // 8 (2.5.0-alpha.10, optional so no new number): the Desktop of program icons and folders
    ensure("desktop", json!({ "items": [], "seeded": false }));
    ensure("sheets", json!([]));
    ensure("seqRuns", json!([]));
    // 8 (2.7.0, optional): habits, and templates (2.7 test 2)
    ensure("habits", json!([]));
    ensure("templates", json!([]));
    // 8 (2.7.0, optional): the Lab's timers, plates and notebook
    ensure("lab", json!({ "timers": [], "plates": [], "notebook": [] }));
    // 9 (3.1.0): Projects. A workspace is a project; its documentation is `pages`, with the
    // columns it is arranged in on the workspace. The page fills in the first columns itself. The
    // number goes up so that an older build opens the file read-only: it would drop `pages`.
    ensure("pages", json!([]));
    // 10 (3.8): things with a lock of their own, sealed (boxes.rs). The number goes up so that an older build opens
    // the file read-only: it would drop `boxes`, and with them everything locked.
    ensure("boxes", json!([]));
    if let Some(library) = obj.get_mut("library").and_then(Value::as_object_mut) {
        if !library.get("cases").is_some_and(Value::is_array) {
            library.insert("cases".into(), json!([]));
        }
    }
    obj.insert("version".into(), json!(SCHEMA_VERSION));
    Ok((data, (from < SCHEMA_VERSION).then_some(from)))
}

fn now_ms() -> u128 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}

/// What reading the data file found
enum Read {
    Data(Value),
    /// sealed by the workspace lock, and Helium is locked
    Locked,
    /// missing, damaged, or sealed with another workspace's key
    Bad,
}
fn read_any(path: &Path) -> Read {
    let Some(v) = fs::read(path)
        .ok()
        .and_then(|b| serde_json::from_slice::<Value>(&b).ok())
    else {
        return Read::Bad;
    };
    if !v.is_object() {
        return Read::Bad;
    }
    if crate::lock::is_envelope(&v) {
        return match crate::lock::open_json(&v) {
            Ok(Some(plain)) if plain.is_object() => Read::Data(plain),
            Ok(_) => Read::Bad,
            Err(_) => Read::Locked,
        };
    }
    Read::Data(v)
}
fn parse(path: &Path) -> Option<Value> {
    match read_any(path) {
        Read::Data(v) => Some(v),
        _ => None,
    }
}
/// The bytes written for `data`: sealed when the workspace lock is on
pub fn encode(data: &Value) -> Result<Vec<u8>, StorageError> {
    if crate::lock::enabled() {
        crate::lock::seal_json(data).map_err(StorageError::Io)
    } else {
        serde_json::to_vec(data).map_err(|e| StorageError::Io(e.to_string()))
    }
}

/// Loads the data file. Never fails: an unreadable file is set aside and the previous save is
/// used; with no usable file at all the app starts empty.
pub fn load(dir: &Path) -> Loaded {
    let main = dir.join(DATA_FILE);
    let mut note = None;
    // sealed and locked: nothing is read, nothing is set aside, until the password is given
    if matches!(read_any(&main), Read::Locked)
        || (!main.exists() && matches!(read_any(&dir.join(BAK_FILE)), Read::Locked))
    {
        return Loaded {
            data: json!({ "locked": true }),
            locked: true,
            note: None,
            read_only: true,
        };
    }
    let raw = if !main.exists() {
        // first run, or only a backup survived
        parse(&dir.join(BAK_FILE)).inspect(|_| {
            note = Some(
                "Your data file was missing, so the last backup was opened instead.".to_string(),
            );
        })
    } else if let Some(v) = parse(&main) {
        Some(v)
    } else {
        // keep the unreadable file: the next save must not destroy the evidence or the backup
        let aside = dir.join(format!("calendar-data.corrupt-{}.json", now_ms()));
        let kept = fs::rename(&main, &aside).is_ok();
        let from_bak = parse(&dir.join(BAK_FILE));
        note = Some(match (&from_bak, kept) {
            (Some(_), _) => "Your data file was damaged, so the last backup was opened instead. The damaged file was kept in the data folder.".to_string(),
            (None, _) => "Your data file was damaged and no backup could be read, so the app started empty. The damaged file was kept in the data folder.".to_string(),
        });
        from_bak
    };
    let Some(raw) = raw else {
        return Loaded {
            data: empty(),
            locked: false,
            note,
            read_only: false,
        };
    };
    match migrate(raw.clone()) {
        Ok((data, Some(from))) => {
            // one copy of the pre-migration file, never overwritten by a later run
            let backup = dir.join(format!("calendar-data.v{from}.backup.json"));
            if !backup.exists() {
                if let Ok(bytes) = encode(&raw) {
                    let _ = fs::write(&backup, bytes);
                }
            }
            Loaded {
                data,
                locked: false,
                note,
                read_only: false,
            }
        }
        Ok((data, None)) => Loaded {
            data,
            locked: false,
            note,
            read_only: false,
        },
        Err(e) => Loaded {
            data: raw,
            locked: false,
            note: Some(e.to_string()),
            read_only: true,
        },
    }
}

/// Saves atomically: write a temp file, flush it to disk, keep the previous save as `.bak`, then
/// rename the temp file into place. A crash at any point leaves either the old or the new file.
pub fn save(dir: &Path, mut data: Value) -> Result<(), StorageError> {
    let io = |e: std::io::Error| StorageError::Io(e.to_string());
    let main = dir.join(DATA_FILE);
    if let Some(found) = parse(&main)
        .map(|v| version_of(&v))
        .filter(|v| *v > SCHEMA_VERSION)
    {
        return Err(StorageError::NewerVersion(found));
    }
    if let Some(obj) = data.as_object_mut() {
        obj.insert("version".into(), json!(SCHEMA_VERSION));
    }
    fs::create_dir_all(dir).map_err(io)?;
    let tmp = dir.join(TMP_FILE);
    let bytes = encode(&data)?;
    {
        let mut f = fs::File::create(&tmp).map_err(io)?;
        f.write_all(&bytes).map_err(io)?;
        f.sync_all().map_err(io)?;
    }
    if main.exists() {
        let _ = fs::copy(&main, dir.join(BAK_FILE));
    }
    fs::rename(&tmp, &main).map_err(io)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    /// A fresh folder under the system temp dir, removed when dropped
    struct TempDir(PathBuf);
    impl TempDir {
        fn new(name: &str) -> Self {
            let p = std::env::temp_dir().join(format!(
                "hw-storage-{name}-{}-{}",
                std::process::id(),
                now_ms()
            ));
            fs::create_dir_all(&p).expect("temp dir");
            TempDir(p)
        }
    }
    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    fn write(dir: &Path, name: &str, text: &str) {
        fs::write(dir.join(name), text).expect("write test file");
    }

    #[test]
    fn the_workspace_lock_seals_the_file_and_a_locked_load_reads_nothing() {
        crate::lock::reset_for_tests();
        let d = TempDir::new("sealed");
        crate::lock::setup(&d.0, "correct horse").expect("lock on");
        let data = json!({ "version": SCHEMA_VERSION, "events": [{ "id": "a", "title": "Secret meeting" }], "settings": {} });
        save(&d.0, data.clone()).expect("save");
        save(&d.0, data.clone()).expect("save again, so a .bak exists");
        for f in [DATA_FILE, BAK_FILE] {
            let raw = fs::read_to_string(d.0.join(f)).expect("read");
            assert!(
                !raw.contains("Secret meeting") && raw.contains(crate::lock::ENVELOPE),
                "{f} is sealed"
            );
        }
        assert_eq!(load(&d.0).data["events"], data["events"]);
        crate::lock::lock_now();
        let l = load(&d.0);
        assert!(l.locked && l.read_only && l.data["locked"] == true);
        assert!(
            d.0.join(DATA_FILE).exists(),
            "a locked file is never set aside as damaged"
        );
        assert!(
            save(&d.0, data.clone()).is_err(),
            "nothing is written while locked"
        );
        assert!(crate::lock::unlock(&d.0, "correct horse").expect("ok"));
        assert_eq!(load(&d.0).data["events"], data["events"]);
        crate::lock::reset_for_tests();
    }

    #[test]
    fn round_trip_keeps_everything() {
        let d = TempDir::new("roundtrip");
        let data = json!({ "version": SCHEMA_VERSION, "events": [{ "id": "a", "title": "Ünïcode ✓" }], "settings": { "prefs": { "theme": "dark" } },
            "boxes": [{ "id": "0123456789abcdef", "show": "hidden", "ring": false, "rings": [], "head": { "v": 1 }, "enc": "c2VhbGVk" }],
            "workspaces": [], "pages": [{ "id": "p", "ws": "w", "title": "Ünïcode ✓", "banner": "17.png", "html": "<p>x</p>" }], "notes": [{ "id": "n" }], "links": [], "alarms": [], "online": [], "weather": { "places": [], "current": null, "cache": {} },
            "desktop": { "items": [{ "id": "i", "kind": "app", "name": "Steam", "path": "C:\\x\\Steam.lnk", "parent": null }], "seeded": true }, "sheets": [{ "id": "s", "name": "OD", "cells": { "A1": "=SUM(B1:B2)" } }], "seqRuns": [{ "id": "q", "name": "Isolate 3", "seq": "ACGT", "status": "done" }], "lab": { "timers": [], "plates": [], "notebook": [{ "id": "e", "title": "Plates", "date": "2026-12-17", "body": "Aim:" }] }, "habits": [{ "id": "h", "name": "Read", "days": [], "created": "2026-12-01", "log": ["2026-12-16"] }],
            "templates": [{ "id": "t", "kind": "life", "name": "Lab day", "data": { "title": "Lab day", "html": "<h2>Aim</h2>", "tags": [] } }],
            "library": { "items": [], "shelves": ["Books"], "trash": [], "cases": [{ "id": "c", "name": "Science", "shelves": ["Books"] }] }, "life": { "topics": [], "posts": [] }, "flash": { "decks": [{ "id": "d", "name": "Bio" }], "cards": [{ "id": "k", "deck": "d", "front": "ATP", "back": "energy", "due": "2027-01-01" }] }, "focusLog": [{ "day": "2026-12-16", "minutes": 25, "task": null }], "reminders": [{ "id": "r", "text": "Call", "at": "2026-12-25T17:00" }],
            "strokes": [{ "id": "s", "tool": "pen", "color": "#7c9cff", "w": 3.0, "pts": [0.0, 0.0, 10.5, 4.0] }] });
        save(&d.0, data.clone()).expect("save");
        let l = load(&d.0);
        assert_eq!(l.data, data);
        assert!(l.note.is_none() && !l.read_only);
        assert!(!d.0.join(TMP_FILE).exists(), "temp file left behind");
    }

    #[test]
    fn migrates_every_older_version_and_backs_up_once() {
        for (from, text) in [
            (1u64, r#"{"events":[{"id":"e1","title":"Old"}]}"#),
            (
                2,
                r#"{"version":2,"events":[],"categories":[{"id":"c"}],"settings":{"view":"week"}}"#,
            ),
            (
                3,
                r#"{"version":3,"events":[],"categories":[],"workspaces":[{"id":"w","boards":[]}],"notes":[{"id":"n"}],"links":[],"settings":{}}"#,
            ),
            (
                6,
                r##"{"version":6,"events":[],"strokes":[{"id":"s","tool":"pen","color":"#7c9cff","w":3,"pts":[0,0,1,1]}],"library":{"items":[{"id":"l","file":"a.txt"}],"shelves":["Books"],"trash":[]},"settings":{}}"##,
            ),
            (
                // 8 -> 9: a workspace with a board and cards becomes a project, unchanged
                8,
                r#"{"version":8,"events":[{"id":"c1","type":"task","title":"Parry","board":"b","list":"l"}],"workspaces":[{"id":"w","name":"SkyArena","boards":[{"id":"b","name":"Combat","lists":[{"id":"l","name":"To Do"}]}]}],"library":{"items":[],"shelves":[],"trash":[],"cases":[]},"settings":{"boardId":"b"}}"#,
            ),
            (
                // 7 -> 8 adds nothing that must exist: `tz` on an event, `notes` on a Library
                // item and `library.templates` are all optional. The number goes up so that an
                // older build opens the file read-only instead of showing zoned events at the wrong time.
                7,
                r#"{"version":7,"events":[{"id":"e7","title":"Kept","start":"2027-03-01T09:00","end":"2027-03-01T10:00"}],"library":{"items":[],"shelves":[],"trash":[],"cases":[{"id":"c","name":"Science","shelves":[]}]},"flash":{"decks":[],"cards":[]},"focusLog":[],"settings":{}}"#,
            ),
            (
                5,
                r#"{"version":5,"events":[{"id":"e","title":"Kept"}],"reminders":[{"id":"r","text":"Call","at":"2026-12-25T17:00"}],"settings":{}}"#,
            ),
            (
                4,
                r#"{"version":4,"events":[],"alarms":[{"id":"a","time":"07:00"}],"library":{"items":[{"id":"l"}],"shelves":["Books"],"trash":[]},"life":{"topics":[],"posts":[{"id":"p"}]},"settings":{}}"#,
            ),
        ] {
            let d = TempDir::new("migrate");
            write(&d.0, DATA_FILE, text);
            let l = load(&d.0);
            assert_eq!(version_of(&l.data), SCHEMA_VERSION, "from v{from}");
            for key in [
                "events",
                "workspaces",
                "notes",
                "links",
                "alarms",
                "online",
                "reminders",
                "strokes",
                "focusLog",
            ] {
                assert!(l.data["templates"].is_array(), "v{from}: templates");
                assert!(l.data["desktop"]["items"].is_array(), "v{from}: desktop");
                assert!(l.data["sheets"].is_array(), "v{from}: sheets");
                assert!(l.data["seqRuns"].is_array(), "v{from}: seqRuns");
                assert!(l.data["pages"].is_array(), "v{from}: pages");
                assert!(l.data[key].is_array(), "v{from}: {key}");
            }
            assert!(
                l.data["library"]["items"].is_array() && l.data["weather"]["places"].is_array()
            );
            assert!(l.data["library"]["cases"].is_array(), "v{from}: bookcases");
            assert!(l.data["flash"]["cards"].is_array(), "v{from}: flashcards");
            let backup = d.0.join(format!("calendar-data.v{from}.backup.json"));
            assert!(backup.exists(), "v{from}: no pre-migration backup");
            let before: Value = serde_json::from_slice(&fs::read(&backup).expect("read backup"))
                .expect("backup json");
            assert_eq!(
                before,
                serde_json::from_str::<Value>(text).expect("fixture"),
                "backup differs from the original"
            );
        }
        // what was there is kept
        let (v, _) = migrate(
            serde_json::from_str(
                r#"{"version":3,"notes":[{"id":"n"}],"settings":{"view":"week"}}"#,
            )
            .expect("fixture"),
        )
        .expect("migrate");
        assert_eq!(v["notes"][0]["id"], "n");
        assert_eq!(v["settings"]["view"], "week");
        assert!(
            v.get("categories").is_none() && v.get("life").is_none(),
            "page-seeded sections must stay absent"
        );
    }

    #[test]
    fn migration_is_idempotent() {
        let (once, from) = migrate(json!({ "version": 2, "events": [] })).expect("first");
        assert_eq!(from, Some(2));
        let (twice, again) = migrate(once.clone()).expect("second");
        assert_eq!(once, twice);
        assert_eq!(again, None);
    }

    /// 2.8b added optional `project` fields (a code folder's id) without a new schema number: a
    /// version 8 file that has them, and one that does not, both keep their rows as they are.
    #[test]
    fn version_8_with_and_without_project_fields_keeps_its_rows() {
        let with = json!({
            "version": 8,
            "events": [{ "id": "t1", "type": "task", "title": "Tune the parry window", "project": "p0123456789ab" }],
            "focusLog": [{ "day": "2026-12-18", "minutes": 25, "task": "t1", "project": "p0123456789ab" }],
            "settings": { "focus": { "phase": "idle", "running": false, "endsAt": 0, "left": 0, "task": null, "project": "p0123456789ab" } }
        });
        let (out, from) = migrate(with.clone()).expect("migrate");
        assert_eq!(from, Some(8));
        assert_eq!(out["version"], SCHEMA_VERSION);
        assert_eq!(out["events"], with["events"]);
        assert_eq!(out["focusLog"], with["focusLog"]);
        assert_eq!(out["settings"], with["settings"]);
        let (plain, from) =
            migrate(json!({ "version": 8, "events": [{ "id": "t2", "type": "task" }] }))
                .expect("migrate");
        assert_eq!(from, Some(8));
        assert!(
            plain["events"][0].get("project").is_none(),
            "nothing is added to old rows"
        );
    }

    /// 8 -> 9: every board, list and card of a workspace is the same afterwards.
    #[test]
    fn version_9_keeps_workspaces_and_pages() {
        let old = json!({ "version": 8,
            "workspaces": [{ "id": "w", "name": "SkyArena", "boards": [{ "id": "b", "name": "Combat", "sensitive": true, "lists": [{ "id": "l", "name": "Done", "limit": 3 }] }] }],
            "events": [{ "id": "c", "type": "task", "board": "b", "list": "l", "order": 2 }], "settings": {} });
        let (v, from) = migrate(old.clone()).expect("migrate");
        assert_eq!(from, Some(8));
        assert_eq!(v["workspaces"], old["workspaces"]);
        assert_eq!(v["events"], old["events"]);
        let mut with = v.clone();
        with["pages"] = json!([{ "id": "p", "ws": "w", "parent": null, "column": "d", "title": "Parry design", "html": "<p>x</p>" }]);
        let (again, from) = migrate(with.clone()).expect("migrate");
        assert_eq!(
            (again, from),
            (with, None),
            "a file with pages is left alone"
        );
    }

    /// 9 -> 10 (3.8): nothing changes but an empty list of locks; a file with locks is left alone.
    #[test]
    fn version_10_adds_locks_and_keeps_the_rest() {
        let old = json!({ "version": 9, "events": [{ "id": "e", "category": "c" }],
            "pages": [{ "id": "p", "ws": "w", "title": "Notes" }], "settings": { "categories": [{ "id": "c", "name": "Work" }] } });
        let (v, from) = migrate(old.clone()).expect("migrate");
        assert_eq!(from, Some(9));
        assert_eq!(v["boxes"], json!([]));
        for key in ["events", "pages", "settings"] {
            assert_eq!(v[key], old[key], "{key}");
        }
        let mut with = v.clone();
        with["boxes"] =
            json!([{ "id": "0123456789abcdef", "head": { "v": 1 }, "enc": "c2VhbGVk" }]);
        let (again, from) = migrate(with.clone()).expect("migrate");
        assert_eq!((again, from), (with, None), "locks stay as they are");
        // a damaged list never stops the rest from opening
        let (v, _) = migrate(json!({ "version": 10, "boxes": "oops" })).expect("migrate");
        assert_eq!(v["boxes"], json!([]));
    }

    #[test]
    fn wrong_shapes_are_repaired() {
        let (v, _) = migrate(json!({ "version": 3, "events": "oops", "notes": {}, "library": [] }))
            .expect("migrate");
        assert!(v["events"].is_array() && v["notes"].is_array() && v["library"].is_object());
    }

    #[test]
    fn newer_file_is_read_only_and_never_overwritten() {
        let d = TempDir::new("newer");
        let text = r#"{"version":99,"events":[{"id":"future"}],"brand_new_section":{"x":1}}"#;
        write(&d.0, DATA_FILE, text);
        let l = load(&d.0);
        assert!(l.read_only);
        assert!(l
            .note
            .as_deref()
            .is_some_and(|n| n.contains("newer version")));
        assert_eq!(
            save(&d.0, json!({ "events": [] })),
            Err(StorageError::NewerVersion(99))
        );
        assert_eq!(
            fs::read_to_string(d.0.join(DATA_FILE)).expect("read"),
            text,
            "newer file was changed"
        );
    }

    #[test]
    fn damaged_file_falls_back_to_backup_and_is_kept() {
        let d = TempDir::new("corrupt");
        write(&d.0, DATA_FILE, r#"{"version":4,"events":[{"id":"x""#); // cut off mid-write
        write(
            &d.0,
            BAK_FILE,
            r#"{"version":4,"events":[{"id":"good"}],"settings":{}}"#,
        );
        let l = load(&d.0);
        assert_eq!(l.data["events"][0]["id"], "good");
        assert!(l.note.as_deref().is_some_and(|n| n.contains("damaged")));
        let kept = fs::read_dir(&d.0).expect("list").flatten().any(|e| {
            e.file_name()
                .to_string_lossy()
                .starts_with("calendar-data.corrupt-")
        });
        assert!(kept, "the damaged file was not kept");
        // the next save must not replace the good backup with the damaged file
        save(&d.0, l.data.clone()).expect("save");
        assert!(parse(&d.0.join(BAK_FILE)).is_some());
    }

    #[test]
    fn nothing_readable_starts_empty() {
        let d = TempDir::new("empty");
        assert!(load(&d.0).data["events"]
            .as_array()
            .is_some_and(Vec::is_empty));
        write(&d.0, DATA_FILE, "not json at all");
        let l = load(&d.0);
        assert!(l.data["events"].as_array().is_some_and(Vec::is_empty) && l.note.is_some());
        write(&d.0, DATA_FILE, "[1,2,3]"); // valid JSON, wrong shape
        assert!(load(&d.0).data.is_object());
    }

    #[test]
    fn save_keeps_previous_as_backup() {
        let d = TempDir::new("bak");
        save(&d.0, json!({ "events": [{ "id": "first" }] })).expect("save 1");
        save(&d.0, json!({ "events": [{ "id": "second" }] })).expect("save 2");
        assert_eq!(
            parse(&d.0.join(BAK_FILE)).expect("bak")["events"][0]["id"],
            "first"
        );
        assert_eq!(load(&d.0).data["events"][0]["id"], "second");
    }
}
