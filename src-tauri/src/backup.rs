//! Backups of the data file: scheduled local copies, restore, import, and a full export.
//!
//! Layout: `<data>/backups/helium-<kind>-<YYYYMMDD-HHMMSS>Z.json`, where kind is `auto`
//! (scheduled), `manual` (the user pressed the button) or `safety` (taken just before a
//! restore replaces the data). Only `auto` copies are pruned.
//!
//! These are copies of `calendar-data.json` only. Library files, pictures and music live in
//! their own folders and are covered by `export_zip`.
//!
//! Ownership: callers hold `AppState::save_lock` around `create` and `restore_*`, so a backup
//! never copies a half-replaced file.

use crate::storage;
use serde_json::{json, Value};
use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

pub const BACKUP_DIR: &str = "backups";
const PREFIX: &str = "helium-";
/// Scheduled copies kept when the setting is missing or out of range.
pub const DEFAULT_KEEP: usize = 14;
const MAX_KEEP: usize = 365;
/// Largest file `restore_from_path` will read: far above any real data file, small enough that
/// picking the wrong file cannot exhaust memory.
const MAX_IMPORT_BYTES: u64 = 512 * 1024 * 1024;
/// Folders of the data folder that a full export includes, besides the data file.
// the vault goes as it is on disk: encrypted, readable only with its password
const EXPORT_FOLDERS: &[&str] = &["library", "media", "music", "vault", "doc-media"];

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Kind {
    Auto,
    Manual,
    Safety,
}
impl Kind {
    fn word(self) -> &'static str {
        match self {
            Kind::Auto => "auto",
            Kind::Manual => "manual",
            Kind::Safety => "safety",
        }
    }
    fn of(name: &str) -> Option<Kind> {
        let rest = name.strip_prefix(PREFIX)?;
        [Kind::Auto, Kind::Manual, Kind::Safety]
            .into_iter()
            .find(|k| rest.starts_with(k.word()))
    }
}

pub fn dir(data: &Path) -> PathBuf {
    data.join(BACKUP_DIR)
}

/// Days since 1970-01-01 to (year, month, day), proleptic Gregorian. Howard Hinnant's
/// `civil_from_days`; exact for every date this app can meet.
fn civil_from_days(days: i64) -> (i64, u32, u32) {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let month = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (yoe + era * 400 + i64::from(month <= 2), month, day)
}

/// `YYYYMMDD-HHMMSS` in UTC, so names sort by time and do not jump when clocks change.
pub fn stamp(at: SystemTime) -> String {
    let secs = at
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0) as i64;
    let (y, m, d) = civil_from_days(secs.div_euclid(86_400));
    let t = secs.rem_euclid(86_400);
    format!(
        "{y:04}{m:02}{d:02}-{:02}{:02}{:02}",
        t / 3_600,
        t % 3_600 / 60,
        t % 60
    )
}

fn io_msg(what: &str, e: io::Error) -> String {
    format!("{what}: {e}")
}

/// Copies the current data file into the backups folder. Returns the new file's name, or
/// `None` when there is no data file yet.
pub fn create(data: &Path, kind: Kind, now: SystemTime) -> Result<Option<String>, String> {
    let source = data.join(storage::DATA_FILE);
    if !source.exists() {
        return Ok(None);
    }
    let folder = dir(data);
    fs::create_dir_all(&folder).map_err(|e| io_msg("Could not make the backups folder", e))?;
    let mut name = format!("{PREFIX}{}-{}Z.json", kind.word(), stamp(now));
    let mut n = 1;
    while folder.join(&name).exists() {
        n += 1;
        name = format!("{PREFIX}{}-{}Z-{n}.json", kind.word(), stamp(now));
    }
    // copy to a temp name first, so a failed copy never looks like a backup
    let tmp = folder.join(format!("{name}.tmp"));
    let copied = fs::copy(&source, &tmp).and_then(|_| fs::rename(&tmp, folder.join(&name)));
    if let Err(e) = copied {
        let _ = fs::remove_file(&tmp);
        return Err(io_msg("Could not write the backup", e));
    }
    Ok(Some(name))
}

fn modified_ms(meta: &fs::Metadata) -> u64 {
    meta.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Backups, newest first: `{ name, kind, at (ms), size }`.
pub fn list(data: &Path) -> Vec<Value> {
    let mut found: Vec<(u64, Value)> = fs::read_dir(dir(data))
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name().to_string_lossy().into_owned();
            let kind = Kind::of(&name)?;
            if !name.ends_with(".json") {
                return None;
            }
            let meta = entry.metadata().ok()?;
            let at = modified_ms(&meta);
            Some((
                at,
                json!({ "name": name, "kind": kind.word(), "at": at, "size": meta.len() }),
            ))
        })
        .collect();
    found.sort_by(|a, b| {
        b.0.cmp(&a.0)
            .then_with(|| b.1["name"].as_str().cmp(&a.1["name"].as_str()))
    });
    found.into_iter().map(|(_, v)| v).collect()
}

/// True when no scheduled backup is newer than `every`.
pub fn due(data: &Path, every: Duration, now: SystemTime) -> bool {
    let now_ms = now
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    !list(data).iter().any(|b| {
        b["kind"] == "auto"
            && now_ms.saturating_sub(b["at"].as_u64().unwrap_or(0)) < every.as_millis() as u64
    })
}

/// Deletes the oldest scheduled backups beyond `keep`. Manual and safety copies are never
/// removed by the app. Returns how many were deleted.
pub fn prune(data: &Path, keep: usize) -> usize {
    let keep = keep.clamp(1, MAX_KEEP);
    let folder = dir(data);
    list(data)
        .iter()
        .filter(|b| b["kind"] == "auto")
        .skip(keep)
        .filter(|b| {
            b["name"]
                .as_str()
                .is_some_and(|n| fs::remove_file(folder.join(n)).is_ok())
        })
        .count()
}

/// Takes a scheduled backup when one is due, then prunes. `every` of `None` means the user
/// turned scheduled backups off. Returns the new backup's name when one was made.
pub fn run_schedule(
    data: &Path,
    every: Option<Duration>,
    keep: usize,
    now: SystemTime,
) -> Result<Option<String>, String> {
    let Some(every) = every else { return Ok(None) };
    if !due(data, every, now) {
        return Ok(None);
    }
    let made = create(data, Kind::Auto, now)?;
    prune(data, keep);
    Ok(made)
}

/// The schedule in the user's settings: (interval, copies to keep). Daily and 14 by default.
pub fn schedule_of(saved: &Value) -> (Option<Duration>, usize) {
    const DAY: u64 = 24 * 60 * 60;
    let every = match saved
        .pointer("/settings/prefs/backupEvery")
        .and_then(Value::as_str)
    {
        Some("off") => None,
        Some("weekly") => Some(Duration::from_secs(7 * DAY)),
        _ => Some(Duration::from_secs(DAY)),
    };
    let keep = saved
        .pointer("/settings/prefs/backupKeep")
        .and_then(Value::as_u64)
        .map(|k| k as usize)
        .filter(|k| (1..=MAX_KEEP).contains(k))
        .unwrap_or(DEFAULT_KEEP);
    (every, keep)
}

fn backup_path(data: &Path, name: &str) -> Result<PathBuf, String> {
    let plain = !name.is_empty()
        && !name.contains(['/', '\\'])
        && !name.contains("..")
        && Kind::of(name).is_some()
        && name.ends_with(".json");
    if !plain {
        return Err("That is not a backup file.".into());
    }
    Ok(dir(data).join(name))
}

/// Replaces the data with one of the app's own backups. A safety copy of the current data is
/// taken first. Returns the restored data.
pub fn restore_named(data: &Path, name: &str, now: SystemTime) -> Result<Value, String> {
    restore_from_path(data, &backup_path(data, name)?, now)
}

/// Replaces the data with a backup file from anywhere (import). The file must be a Helium
/// Workspace data file from this version or an older one; it is migrated on the way in.
pub fn restore_from_path(data: &Path, file: &Path, now: SystemTime) -> Result<Value, String> {
    let meta = fs::metadata(file).map_err(|e| io_msg("Could not read that file", e))?;
    if meta.len() > MAX_IMPORT_BYTES {
        return Err("That file is too large to be a Helium Workspace backup.".into());
    }
    let bytes = fs::read(file).map_err(|e| io_msg("Could not read that file", e))?;
    let mut parsed: Value = serde_json::from_slice(&bytes).map_err(|_| {
        "That file is not a Helium Workspace backup (it is not valid JSON).".to_string()
    })?;
    if crate::lock::is_envelope(&parsed) {
        parsed = crate::lock::open_json(&parsed)?.ok_or(
            "That backup was locked with a different workspace password, so it cannot be opened here.",
        )?;
    }
    let looks_right = parsed.is_object()
        && (parsed.get("events").is_some_and(Value::is_array) || parsed.get("version").is_some());
    if !looks_right {
        return Err("That file is not a Helium Workspace backup.".into());
    }
    let (migrated, _) = storage::migrate(parsed).map_err(|e| e.to_string())?;
    create(data, Kind::Safety, now)?;
    storage::save(data, migrated.clone()).map_err(|e| e.to_string())?;
    Ok(migrated)
}

/// Writes everything (the data file plus the library, pictures and music folders) into one
/// zip at `dest`. Returns the number of files written. The search index and the backups
/// folder are left out: the first is rebuilt, the second would nest old copies.
pub fn export_zip(data: &Path, dest: &Path) -> Result<usize, String> {
    let fail = |e: &dyn std::fmt::Display| format!("Could not write the export: {e}");
    let tmp = dest.with_extension("zip.tmp");
    let result = (|| -> Result<usize, String> {
        let file = fs::File::create(&tmp).map_err(|e| fail(&e))?;
        let mut zip = zip::ZipWriter::new(io::BufWriter::new(file));
        let options = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated)
            .large_file(true);
        let mut count = 0;
        let mut add = |zip: &mut zip::ZipWriter<io::BufWriter<fs::File>>,
                       path: &Path,
                       name: String|
         -> Result<(), String> {
            let mut source = fs::File::open(path).map_err(|e| fail(&e))?;
            zip.start_file(name, options).map_err(|e| fail(&e))?;
            io::copy(&mut source, zip).map_err(|e| fail(&e))?;
            count += 1;
            Ok(())
        };
        let main = data.join(storage::DATA_FILE);
        if main.exists() {
            add(&mut zip, &main, storage::DATA_FILE.to_string())?;
        }
        let mut folders: Vec<(PathBuf, PathBuf)> = EXPORT_FOLDERS
            .iter()
            .map(|f| (data.join(f), data.to_path_buf()))
            .collect();
        // 3.4: the vault's files are in a folder of the user's, encrypted as they are
        if let Some(d) = crate::vault::files_folder(data) {
            if let Some(up) = d.parent().map(Path::to_path_buf) {
                folders.push((d, up));
            }
        }
        for (folder, root) in folders {
            let mut stack = vec![folder];
            while let Some(current) = stack.pop() {
                let Ok(entries) = fs::read_dir(&current) else {
                    continue;
                };
                for entry in entries.flatten() {
                    let path = entry.path();
                    let Ok(kind) = entry.file_type() else {
                        continue;
                    };
                    if kind.is_dir() {
                        stack.push(path);
                    } else if kind.is_file() {
                        let Ok(rel) = path.strip_prefix(&root) else {
                            continue;
                        };
                        let name = rel
                            .components()
                            .map(|c| c.as_os_str().to_string_lossy())
                            .collect::<Vec<_>>()
                            .join("/");
                        add(&mut zip, &path, name)?;
                    }
                }
            }
        }
        let mut inner = zip.finish().map_err(|e| fail(&e))?;
        inner.flush().map_err(|e| fail(&e))?;
        inner.get_ref().sync_all().map_err(|e| fail(&e))?;
        Ok(count)
    })();
    match result {
        Ok(count) => fs::rename(&tmp, dest).map(|_| count).map_err(|e| fail(&e)),
        Err(e) => {
            let _ = fs::remove_file(&tmp);
            Err(e)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Temp(PathBuf);
    impl Temp {
        fn new(tag: &str) -> Self {
            let d = std::env::temp_dir().join(format!(
                "helium-backup-{tag}-{}-{:?}",
                std::process::id(),
                std::thread::current().id()
            ));
            let _ = fs::remove_dir_all(&d);
            fs::create_dir_all(&d).expect("temp dir");
            Temp(d)
        }
    }
    impl Drop for Temp {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    fn at(secs: u64) -> SystemTime {
        UNIX_EPOCH + Duration::from_secs(secs)
    }
    fn write_data(d: &Path, v: &Value) {
        fs::write(d.join(storage::DATA_FILE), v.to_string()).expect("write data");
    }
    /// Sets a backup's modified time, which is what `list`, `due` and `prune` go by.
    fn touch(d: &Path, name: &str, when: SystemTime) {
        let f = fs::File::options()
            .write(true)
            .open(dir(d).join(name))
            .expect("open backup");
        f.set_modified(when).expect("set time");
    }

    #[test]
    fn stamps_are_utc_calendar_dates() {
        assert_eq!(stamp(at(0)), "19700101-000000");
        assert_eq!(stamp(at(951_782_399)), "20000228-235959");
        assert_eq!(stamp(at(951_782_400)), "20000229-000000"); // leap day in a century year
        assert_eq!(stamp(at(951_868_800)), "20000301-000000");
        assert_eq!(stamp(at(1_709_164_800)), "20240229-000000");
        assert_eq!(stamp(at(1_797_438_780)), "20261216-163300");
        assert_eq!(stamp(at(4_102_444_799)), "20991231-235959");
        assert_eq!(stamp(at(4_107_542_400)), "21000301-000000"); // 2100 is not a leap year
    }

    #[test]
    fn create_copies_the_data_file_and_never_overwrites() {
        let t = Temp::new("create");
        assert_eq!(
            create(&t.0, Kind::Manual, at(10)).expect("no data yet"),
            None
        );
        write_data(&t.0, &json!({ "version": 5, "events": [{ "id": "a" }] }));
        let a = create(&t.0, Kind::Manual, at(10))
            .expect("first")
            .expect("name");
        let b = create(&t.0, Kind::Manual, at(10))
            .expect("second")
            .expect("name");
        assert_ne!(a, b, "same second gets a different name");
        assert_eq!(
            fs::read(dir(&t.0).join(&a)).expect("read"),
            fs::read(t.0.join(storage::DATA_FILE)).expect("read")
        );
        assert_eq!(list(&t.0).len(), 2);
        assert!(!fs::read_dir(dir(&t.0))
            .expect("dir")
            .flatten()
            .any(|e| e.file_name().to_string_lossy().ends_with(".tmp")));
    }

    #[test]
    fn schedule_makes_one_per_interval_and_prunes_only_scheduled_copies() {
        let t = Temp::new("schedule");
        write_data(&t.0, &json!({ "version": 5, "events": [] }));
        let day = Duration::from_secs(86_400);
        let manual = create(&t.0, Kind::Manual, at(1))
            .expect("manual")
            .expect("name");
        touch(&t.0, &manual, at(1));
        let mut made = 0;
        // twelve "saves" an hour apart for 5 days: one backup a day, three kept
        for hour in 0..120u64 {
            let now = at(1_000_000 + hour * 3_600);
            if let Some(name) = run_schedule(&t.0, Some(day), 3, now).expect("schedule") {
                touch(&t.0, &name, now);
                made += 1;
            }
        }
        assert_eq!(made, 5);
        let left = list(&t.0);
        assert_eq!(left.iter().filter(|b| b["kind"] == "auto").count(), 3);
        assert!(
            left.iter().any(|b| b["name"] == manual.as_str()),
            "manual copy survives"
        );
        assert_eq!(
            run_schedule(&t.0, None, 3, at(9_000_000)).expect("off"),
            None
        );
    }

    #[test]
    fn settings_choose_the_schedule() {
        let day = Duration::from_secs(86_400);
        assert_eq!(schedule_of(&json!({})), (Some(day), DEFAULT_KEEP));
        let off = json!({ "settings": { "prefs": { "backupEvery": "off", "backupKeep": 5 } } });
        assert_eq!(schedule_of(&off), (None, 5));
        let weekly =
            json!({ "settings": { "prefs": { "backupEvery": "weekly", "backupKeep": 0 } } });
        assert_eq!(schedule_of(&weekly), (Some(day * 7), DEFAULT_KEEP));
    }

    #[test]
    fn restore_swaps_the_data_and_keeps_a_safety_copy() {
        let t = Temp::new("restore");
        write_data(&t.0, &json!({ "version": 5, "events": [{ "id": "old" }] }));
        let name = create(&t.0, Kind::Manual, at(10))
            .expect("backup")
            .expect("name");
        write_data(&t.0, &json!({ "version": 5, "events": [{ "id": "new" }] }));
        let restored = restore_named(&t.0, &name, at(20)).expect("restore");
        assert_eq!(restored["events"][0]["id"], "old");
        assert_eq!(storage::load(&t.0).data["events"][0]["id"], "old");
        let safety: Vec<Value> = list(&t.0)
            .into_iter()
            .filter(|b| b["kind"] == "safety")
            .collect();
        assert_eq!(safety.len(), 1);
        let kept: Value = serde_json::from_slice(
            &fs::read(dir(&t.0).join(safety[0]["name"].as_str().expect("name"))).expect("read"),
        )
        .expect("json");
        assert_eq!(
            kept["events"][0]["id"], "new",
            "what was replaced can be brought back"
        );
    }

    #[test]
    fn restore_migrates_older_files_and_refuses_bad_ones() {
        let t = Temp::new("import");
        write_data(
            &t.0,
            &json!({ "version": 5, "events": [{ "id": "current" }] }),
        );
        let old = t.0.join("old.json");
        fs::write(&old, r#"{"version":2,"events":[{"id":"from-v2"}]}"#).expect("write");
        let got = restore_from_path(&t.0, &old, at(5)).expect("import");
        assert_eq!(got["version"], storage::SCHEMA_VERSION);
        assert!(got["reminders"].is_array());
        for (text, why) in [
            ("not json", "not valid JSON"),
            ("[1,2,3]", "not a Helium Workspace backup"),
            (r#"{"hello":"world"}"#, "not a Helium Workspace backup"),
            (r#"{"version":99,"events":[]}"#, "newer version"),
        ] {
            let bad = t.0.join("bad.json");
            fs::write(&bad, text).expect("write");
            let err = restore_from_path(&t.0, &bad, at(6)).expect_err(text);
            assert!(err.contains(why), "{text}: {err}");
        }
        assert_eq!(
            storage::load(&t.0).data["events"][0]["id"],
            "from-v2",
            "a refused file changes nothing"
        );
        assert!(restore_from_path(&t.0, &t.0.join("missing.json"), at(7)).is_err());
    }

    #[test]
    fn only_the_apps_own_backup_names_are_accepted() {
        let t = Temp::new("names");
        for bad in [
            "",
            "../calendar-data.json",
            "helium-auto-x/../../y.json",
            "..\\helium-auto-1.json",
            "calendar-data.json",
            "helium-auto-20260101-000000Z.txt",
        ] {
            assert!(backup_path(&t.0, bad).is_err(), "{bad:?}");
        }
        assert!(backup_path(&t.0, "helium-auto-20260101-000000Z.json").is_ok());
    }

    #[test]
    fn export_zip_holds_the_data_and_the_folders() {
        let t = Temp::new("zip");
        write_data(&t.0, &json!({ "version": 5, "events": [{ "id": "z" }] }));
        fs::create_dir_all(t.0.join("library/.text")).expect("dirs");
        fs::create_dir_all(t.0.join("backups")).expect("dirs");
        fs::write(t.0.join("library/book.txt"), "hello").expect("write");
        fs::write(t.0.join("library/.text/book.txt.txt"), "hello").expect("write");
        fs::write(t.0.join("backups/helium-auto-1.json"), "{}").expect("write");
        fs::write(t.0.join("index.sqlite"), "x").expect("write");
        let dest = t.0.join("out.zip");
        assert_eq!(export_zip(&t.0, &dest).expect("export"), 3);
        let mut archive = zip::ZipArchive::new(fs::File::open(&dest).expect("open")).expect("zip");
        let mut names: Vec<String> = (0..archive.len())
            .map(|i| {
                archive
                    .by_index(i)
                    .expect("entry")
                    .name()
                    .expect("name")
                    .into_owned()
            })
            .collect();
        names.sort();
        assert_eq!(
            names,
            [
                "calendar-data.json",
                "library/.text/book.txt.txt",
                "library/book.txt"
            ]
        );
        let mut text = String::new();
        io::Read::read_to_string(
            &mut archive.by_name("library/book.txt").expect("entry"),
            &mut text,
        )
        .expect("read");
        assert_eq!(text, "hello");
        assert!(!t.0.join("out.zip.tmp").exists());
    }
}
