//! Locks for one thing at a time (3.8, decision 077): a calendar category, a project, a board, a page, a Library
//! item, a sheet or a note, each with a password of its own.
//!
//! The page keeps the contents out of everything it saves and hands them here as text; what goes into the data file
//! is a sealed copy (`enc`) and two sealed copies of the lock's own key, one opened by the password and one by the
//! recovery key. The files of a locked thing are sealed in place with the same key (lockfiles.rs, `HWBOX1`) and get
//! a name that says nothing.
//!
//! Ownership: this module alone holds the open keys, wiped when a lock is closed or Helium ends. A key or a password
//! never goes back to the page. The mutex is held only to copy a key out, never while deriving or sealing, and no
//! other lock is taken while it is held.

use crate::lockfiles;
use crate::vault::{self, KEY_LEN};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::Path;
use std::sync::Mutex;
use zeroize::Zeroizing;

type Key = Zeroizing<[u8; KEY_LEN]>;
const VERSION: u64 = 1;
/// Letters and digits in the id of a lock.
pub const ID_LEN: usize = 16;
/// Files one lock can hold.
const FILES_MAX: usize = 5_000;
pub const LOCKED: &str = "This is locked. Open it with its password first.";

static OPEN: Mutex<Option<HashMap<String, Key>>> = Mutex::new(None);

fn with<R>(f: impl FnOnce(&mut HashMap<String, Key>) -> R) -> R {
    f(OPEN
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .get_or_insert_with(HashMap::new))
}
fn copy(k: &Key) -> Key {
    let mut c: Key = Zeroizing::new([0u8; KEY_LEN]);
    c.copy_from_slice(k.as_ref());
    c
}
/// Whether `id` can be the id of a lock. It is part of file headers and of what is signed.
pub fn is_id(id: &str) -> bool {
    id.len() == ID_LEN
        && id
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}
fn check_id(id: &str) -> Result<(), String> {
    is_id(id)
        .then_some(())
        .ok_or_else(|| "That is not a lock.".to_string())
}
fn aad(id: &str, what: &str) -> Vec<u8> {
    format!("helium-box v1 {id} {what}").into_bytes()
}
/// A copy of the key of an open lock, wiped when dropped.
pub(crate) fn key(id: &str) -> Option<Key> {
    with(|m| m.get(id).map(copy))
}
fn need(id: &str) -> Result<Key, String> {
    check_id(id)?;
    key(id).ok_or_else(|| LOCKED.to_string())
}

/// The two sealed copies of `key`, and the recovery key as text (shown once).
fn wrap(id: &str, key: &Key, password: &str) -> Result<(Value, Zeroizing<String>), String> {
    let rec: Zeroizing<[u8; vault::RECOVERY_BYTES]> = Zeroizing::new(vault::random()?);
    let k = vault::kdf_now();
    let head = json!({
        "v": VERSION, "kdf": vault::kdf_json(k),
        "pass": vault::wrap_key(key, &aad(id, "password"), password.as_bytes(), k)?,
        "recovery": vault::wrap_key(key, &aad(id, "recovery"), &rec[..], k)?,
    });
    Ok((head, vault::recovery_text(&rec)))
}

/// Makes a lock and leaves it open: `{ head, recovery }`.
pub fn make(id: &str, password: &str) -> Result<Value, String> {
    check_id(id)?;
    vault::check_password(password)?;
    if key(id).is_some() {
        return Err("This lock exists already.".into());
    }
    let raw: [u8; KEY_LEN] = vault::random()?;
    let k: Key = Zeroizing::new(raw);
    let (head, recovery) = wrap(id, &k, password)?;
    with(|m| m.insert(id.to_string(), k));
    Ok(json!({ "head": head, "recovery": recovery.as_str() }))
}

/// Opens a lock with its password or, when that does not fit, with its recovery key. The contents, or None when
/// neither fits.
pub fn open(
    id: &str,
    head: &Value,
    enc: &Value,
    secret: &str,
) -> Result<Option<Zeroizing<String>>, String> {
    check_id(id)?;
    if head.get("v").and_then(Value::as_u64).unwrap_or(0) > VERSION {
        return Err("This was locked by a newer Helium. Update Helium to open it.".into());
    }
    let mut k = vault::unwrap_key(head, "pass", &aad(id, "password"), secret.as_bytes())?;
    if k.is_none() {
        if let Some(rec) = vault::recovery_bytes(secret) {
            k = vault::unwrap_key(head, "recovery", &aad(id, "recovery"), &rec[..])?;
        }
    }
    let Some(k) = k else { return Ok(None) };
    let text = unseal_with(id, &k, enc)?;
    with(|m| m.insert(id.to_string(), k));
    Ok(Some(text))
}
fn unseal_with(id: &str, k: &Key, enc: &Value) -> Result<Zeroizing<String>, String> {
    let plain = vault::open_blob(k, &aad(id, "contents"), enc)?.ok_or(
        "What was locked is damaged and could not be opened. A backup may hold a good copy.",
    )?;
    std::str::from_utf8(&plain)
        .map(|s| Zeroizing::new(s.to_string()))
        .map_err(|_| "What was locked is damaged (not text).".into())
}
/// The contents of an open lock, sealed for the data file.
pub fn seal(id: &str, text: &str) -> Result<Value, String> {
    vault::seal_blob(&*need(id)?, &aad(id, "contents"), text.as_bytes())
}
/// A new password and a new recovery key for an open lock: `{ head, recovery }`. The contents need no new sealing.
pub fn rekey(id: &str, password: &str) -> Result<Value, String> {
    vault::check_password(password)?;
    let (head, recovery) = wrap(id, &need(id)?, password)?;
    Ok(json!({ "head": head, "recovery": recovery.as_str() }))
}
/// Forgets the key of one lock, or of all of them.
pub fn close(id: Option<&str>) {
    with(|m| match id {
        Some(id) => {
            m.remove(id);
        }
        None => m.clear(),
    });
}

/// A folder and a plain file name in it, from the page: never a path.
fn file_in(data: &Path, folder: &str, name: &str) -> Result<std::path::PathBuf, String> {
    let fine = !name.is_empty()
        && name.len() <= 255
        && !name.starts_with('.')
        && !name.contains(['/', '\\', '\0', ':']);
    if !lockfiles::FOLDERS.contains(&folder) || folder == "music" || !fine {
        return Err("That file cannot be locked.".into());
    }
    Ok(data.join(folder).join(name))
}

fn original(data: &Path, name: &str) -> std::path::PathBuf {
    data.join("library")
        .join(format!("{}{name}", crate::office::ORIGINAL))
}

/// Twenty digits and an ending: what a file of a lock is called.
fn says_nothing(name: &str) -> bool {
    let digits = name.split('.').next().unwrap_or_default();
    digits.len() == 20 && digits.bytes().all(|b| b.is_ascii_digit())
}
/// Seals files with the key of an open lock. With `new_names` (when it is locked) each gets a name of digits and its
/// old ending, because the old one often is the title; without (a file added while it is open and in use) it keeps
/// its name until then. `[{ folder, file, now }]`; a file that is missing keeps its name. Stops at the first
/// failure, with what was done so far put back.
pub fn seal_files(
    data: &Path,
    id: &str,
    files: &[(String, String)],
    new_names: bool,
) -> Result<Vec<Value>, String> {
    need(id)?;
    if files.len() > FILES_MAX {
        return Err(format!("A lock can hold {FILES_MAX} files at most."));
    }
    let mut out = Vec::new();
    let mut done: Vec<(std::path::PathBuf, std::path::PathBuf)> = Vec::new();
    let result = (|| {
        for (folder, name) in files {
            let from = file_in(data, folder, name)?;
            let sealed = lockfiles::box_of(&from);
            if !from.is_file()
                || sealed.as_deref().is_some_and(|b| b != id)
                || (sealed.is_some() && (!new_names || says_nothing(name)))
            {
                out.push(json!({ "folder": folder, "file": name, "now": name }));
                continue;
            }
            if !new_names {
                lockfiles::seal_into_box(&from, &from, id)?;
                if folder == "library" {
                    crate::library::forget_copies(data, name);
                }
                out.push(json!({ "folder": folder, "file": name, "now": name }));
                continue;
            }
            let n = u64::from_le_bytes(vault::random()?);
            let ending = Path::new(name)
                .extension()
                .map(|e| format!(".{}", e.to_string_lossy()))
                .unwrap_or_default();
            let now = format!("{n:020}{ending}");
            let to = data.join(folder).join(&now);
            lockfiles::seal_into_box(&from, &to, id)?;
            done.push((from.clone(), to));
            std::fs::remove_file(&from)
                .map_err(|e| format!("The readable copy of a file could not be removed: {e}"))?;
            if folder == "library" {
                crate::library::forget_copies(data, name);
                // an Office file as it came, kept before the first change
                let (old, kept) = (original(data, name), original(data, &now));
                if old.is_file() {
                    lockfiles::seal_into_box(&old, &kept, id)?;
                    done.push((old.clone(), kept));
                    std::fs::remove_file(&old).map_err(|e| e.to_string())?;
                }
            }
            out.push(json!({ "folder": folder, "file": name, "now": now }));
        }
        Ok(())
    })();
    match result {
        Ok(()) => Ok(out),
        Err(e) => {
            for (from, to) in done {
                if from.is_file() || lockfiles::free_from_box(&to, &from).is_ok() {
                    let _ = std::fs::remove_file(&to);
                }
            }
            Err(e)
        }
    }
}
/// Takes files out of an open lock again: as readable as the rest of Helium's files, under the name each had before
/// (`(folder, name now, name before)`), which is the one older backups know. A name that is taken is not taken over:
/// `[{ folder, file, now }]` says where each one is.
pub fn free_files(
    data: &Path,
    id: &str,
    files: &[(String, String, String)],
) -> Result<Vec<Value>, String> {
    need(id)?;
    let mut out = Vec::new();
    for (folder, name, before) in files {
        let from = file_in(data, folder, name)?;
        if lockfiles::box_of(&from).as_deref() != Some(id) {
            out.push(json!({ "folder": folder, "file": name, "now": name }));
            continue;
        }
        let wanted = file_in(data, folder, before)?;
        let now = if wanted.exists() { name } else { before };
        free_one(&from, &data.join(folder).join(now))?;
        if folder == "library" {
            let old = original(data, name);
            if lockfiles::box_of(&old).as_deref() == Some(id) {
                free_one(&old, &original(data, now))?;
            }
            crate::library::index(data, now); // the search finds it again
        }
        out.push(json!({ "folder": folder, "file": name, "now": now }));
    }
    Ok(out)
}
fn free_one(from: &Path, to: &Path) -> Result<(), String> {
    lockfiles::free_from_box(from, to)?;
    if from != to {
        std::fs::remove_file(from).map_err(|e| e.to_string())?;
    }
    Ok(())
}
/// Deletes every file of a lock, open or not: for something thrown away without its password.
pub fn drop_files(data: &Path, id: &str) -> Result<usize, String> {
    check_id(id)?;
    Ok(lockfiles::all_files(data)
        .into_iter()
        .filter(|p| lockfiles::box_of(p).as_deref() == Some(id) && std::fs::remove_file(p).is_ok())
        .count())
}

// ------------------------------------------------------------------ older copies of the data
// Backups made before something was locked still hold it. The page takes it out of each of them (web/boxes.js knows
// what belongs to what) and writes it back with the sealed contents in its place.

/// `backups/<name>` and the copies beside the data file, but never the data file.
pub fn copies(data: &Path) -> Vec<String> {
    let names = |dir: std::path::PathBuf, keep: fn(&str) -> bool| -> Vec<String> {
        std::fs::read_dir(dir)
            .into_iter()
            .flatten()
            .flatten()
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .filter(|n| keep(n))
            .collect()
    };
    let mut out: Vec<String> = names(crate::backup::dir(data), |n| n.ends_with(".json"))
        .into_iter()
        .map(|n| format!("backups/{n}"))
        .collect();
    out.extend(names(data.to_path_buf(), is_copy));
    out.sort();
    out
}
fn is_copy(n: &str) -> bool {
    n == "calendar-data.json.bak"
        || (n.starts_with("calendar-data.")
            && n.ends_with(".json")
            && n != crate::storage::DATA_FILE)
}
fn copy_path(data: &Path, name: &str) -> Result<std::path::PathBuf, String> {
    let plain = |n: &str| !n.is_empty() && !n.contains(['/', '\\', '\0', ':']) && !n.contains("..");
    match name.strip_prefix("backups/") {
        Some(n) if plain(n) && n.ends_with(".json") => Ok(crate::backup::dir(data).join(n)),
        None if plain(name) && is_copy(name) => Ok(data.join(name)),
        _ => Err("That is not a copy of the data.".into()),
    }
}
/// One older copy; None when it cannot be read (damaged, or another workspace's password).
pub fn read_copy(data: &Path, name: &str) -> Result<Option<Value>, String> {
    let bytes = std::fs::read(copy_path(data, name)?).map_err(|e| e.to_string())?;
    match serde_json::from_slice::<Value>(&bytes) {
        Ok(v) if crate::lock::is_envelope(&v) => crate::lock::open_json(&v),
        Ok(v) if v.is_object() => Ok(Some(v)),
        _ => Ok(None),
    }
}
/// Writes an older copy back, sealed if the workspace lock is on, with the date it had: the backup schedule and the
/// list go by it.
pub fn write_copy(data: &Path, name: &str, v: &Value) -> Result<(), String> {
    let p = copy_path(data, name)?;
    let date = std::fs::metadata(&p)
        .and_then(|m| m.modified())
        .map_err(|e| e.to_string())?;
    let bytes = if crate::lock::enabled() {
        crate::lock::seal_json(v)?
    } else {
        serde_json::to_vec(v).map_err(|e| e.to_string())?
    };
    vault::write_atomic(&p, &bytes).map_err(|e| e.to_string())?;
    std::fs::File::options()
        .write(true)
        .open(&p)
        .and_then(|f| f.set_modified(date))
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    const PW: &str = "correct horse battery";

    fn id(n: u64) -> String {
        format!("{n:016x}")
    }
    fn folder(name: &str) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("helium-boxes-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        for f in lockfiles::FOLDERS {
            fs::create_dir_all(d.join(f)).unwrap();
        }
        d
    }

    #[test]
    fn a_lock_opens_with_its_password_and_with_its_recovery_key_only() {
        let a = id(1);
        let made = make(&a, PW).unwrap();
        let enc = seal(&a, "{\"secret\":\"Ünï ✓\"}").unwrap();
        assert!(!enc.to_string().contains("secret"));
        close(Some(&a));
        assert_eq!(seal(&a, "x").unwrap_err(), LOCKED);
        let head = &made["head"];
        assert!(open(&a, head, &enc, "wrong password").unwrap().is_none());
        assert!(key(&a).is_none(), "a wrong password opens nothing");
        assert_eq!(
            open(&a, head, &enc, PW).unwrap().unwrap().as_str(),
            "{\"secret\":\"Ünï ✓\"}"
        );
        close(Some(&a));
        let rec = made["recovery"].as_str().unwrap().to_lowercase();
        assert!(open(&a, head, &enc, &rec).unwrap().is_some());
        close(Some(&a));
    }

    #[test]
    fn a_new_password_ends_the_old_one_and_the_old_recovery_key() {
        let a = id(2);
        let first = make(&a, PW).unwrap();
        let enc = seal(&a, "text").unwrap();
        let next = rekey(&a, "another long password").unwrap();
        close(Some(&a));
        let old = first["recovery"].as_str().unwrap();
        assert!(open(&a, &next["head"], &enc, PW).unwrap().is_none());
        assert!(open(&a, &next["head"], &enc, old).unwrap().is_none());
        assert!(open(&a, &next["head"], &enc, "another long password")
            .unwrap()
            .is_some());
        close(Some(&a));
    }

    #[test]
    fn contents_moved_to_another_lock_or_changed_do_not_open() {
        let (a, b) = (id(3), id(4));
        make(&a, PW).unwrap();
        let hb = make(&b, PW).unwrap();
        let mut enc = seal(&a, "text").unwrap();
        assert!(open(&b, &hb["head"], &enc, PW).is_err());
        enc["sealed"] = json!("AAAA");
        assert!(unseal_with(&a, &key(&a).unwrap(), &enc).is_err());
        close(Some(&a));
        close(Some(&b));
    }

    #[test]
    fn ids_and_file_names_from_the_page_are_checked() {
        for bad in [
            "",
            "ABCDEF0123456789",
            "../../etc/passwd",
            "0123456789abcde",
        ] {
            assert!(make(bad, PW).is_err(), "{bad}");
        }
        let d = folder("names");
        for (f, n) in [
            ("library", "../x"),
            ("library", ".text"),
            ("music", "a.mp3"),
            ("backups", "x.json"),
            ("library", "a:b"),
            ("library", ""),
        ] {
            assert!(file_in(&d, f, n).is_err(), "{f}/{n}");
        }
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn older_copies_keep_their_date_and_nothing_else_can_be_written() {
        let d = folder("copies");
        fs::create_dir_all(crate::backup::dir(&d)).unwrap();
        let (a, b) = ("backups/helium-auto-x.json", "calendar-data.v9.backup.json");
        for n in [a, b, "calendar-data.json", "calendar-data.json.bak"] {
            fs::write(d.join(n), "{\"events\":[1]}").unwrap();
        }
        fs::write(d.join("backups/broken.json"), "{\"ev").unwrap();
        let day = std::time::SystemTime::now() - std::time::Duration::from_secs(86_400);
        fs::File::options()
            .write(true)
            .open(d.join(a))
            .unwrap()
            .set_modified(day)
            .unwrap();
        assert_eq!(
            copies(&d),
            [a, "backups/broken.json", b, "calendar-data.json.bak"]
                .map(String::from)
                .to_vec()
                .into_iter()
                .collect::<std::collections::BTreeSet<_>>()
                .into_iter()
                .collect::<Vec<_>>()
        );
        assert_eq!(read_copy(&d, a).unwrap().unwrap()["events"][0], 1);
        assert!(read_copy(&d, "backups/broken.json").unwrap().is_none());
        write_copy(&d, a, &json!({ "events": [] })).unwrap();
        let at = fs::metadata(d.join(a)).unwrap().modified().unwrap();
        assert!(at.duration_since(day).unwrap_or_default().as_secs() < 2);
        for bad in [
            "calendar-data.json",
            "../x.json",
            "backups/../calendar-data.json",
            "lock.json",
            "backups/x.txt",
        ] {
            assert!(write_copy(&d, bad, &json!({})).is_err(), "{bad}");
        }
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn a_thrown_away_lock_takes_only_its_own_files() {
        let d = folder("drop");
        let (a, b) = (id(6), id(7));
        for (i, n) in [(&a, "1.png"), (&b, "2.png")] {
            make(i, PW).unwrap();
            fs::write(d.join("media").join(n), n).unwrap();
            seal_files(&d, i, &[("media".into(), n.into())], true).unwrap();
        }
        fs::write(d.join("media/3.png"), "plain").unwrap();
        close(Some(&a));
        close(Some(&b));
        assert_eq!(drop_files(&d, &a).unwrap(), 1);
        assert_eq!(fs::read_dir(d.join("media")).unwrap().count(), 2);
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn files_are_sealed_under_a_new_name_and_come_back_whole() {
        let d = folder("files");
        let a = id(5);
        make(&a, PW).unwrap();
        let plain: Vec<u8> = (0..2_500_000u32).map(|i| (i * 31 % 251) as u8).collect();
        fs::write(d.join("library/123-My secret paper.docx"), &plain).unwrap();
        fs::create_dir_all(d.join("library/.text")).unwrap();
        fs::write(
            d.join("library/.text/123-My secret paper.docx.txt"),
            "words",
        )
        .unwrap();
        let list = vec![
            (
                "library".to_string(),
                "123-My secret paper.docx".to_string(),
            ),
            ("media".to_string(), "gone.png".to_string()),
        ];
        let out = seal_files(&d, &a, &list, true).unwrap();
        let now = out[0]["now"].as_str().unwrap().to_string();
        assert_eq!(out[1]["now"], "gone.png");
        assert!(now.ends_with(".docx") && !now.contains("secret"));
        assert!(!d.join("library/123-My secret paper.docx").exists());
        assert!(!d
            .join("library/.text/123-My secret paper.docx.txt")
            .exists());
        let p = d.join("library").join(&now);
        assert!(fs::read(&p).unwrap().starts_with(b"HWBOX1\n"));
        assert_eq!(&lockfiles::read(&p).unwrap()[..], &plain[..]);
        // one added while it is open: sealed where it is, renamed when it is locked
        fs::write(d.join("media/9-title.png"), "pic").unwrap();
        let added = [("media".to_string(), "9-title.png".to_string())];
        let same = seal_files(&d, &a, &added, false).unwrap();
        assert_eq!(same[0]["now"], "9-title.png");
        assert_eq!(
            lockfiles::box_of(&d.join("media/9-title.png")),
            Some(a.clone())
        );
        let later = seal_files(&d, &a, &added, true).unwrap();
        let moved = d.join("media").join(later[0]["now"].as_str().unwrap());
        assert!(!d.join("media/9-title.png").exists());
        assert_eq!(&lockfiles::read(&moved).unwrap()[..], b"pic");
        // written again while open: still sealed with the lock's key
        lockfiles::write(&p, b"changed").unwrap();
        assert!(fs::read(&p).unwrap().starts_with(b"HWBOX1\n"));
        assert_eq!(lockfiles::plain_len(&p).unwrap(), 7);
        let k = key(&a).unwrap();
        close(Some(&a));
        assert_eq!(lockfiles::read(&p).unwrap_err(), LOCKED);
        assert_eq!(lockfiles::write(&p, b"no").unwrap_err(), LOCKED);
        assert_eq!(
            lockfiles::serve(&d, &format!("/library/{now}"), None).status,
            403
        );
        with(|m| m.insert(a.clone(), k));
        let before = "123-My secret paper.docx".to_string();
        let freed = free_files(&d, &a, &[("library".into(), now.clone(), before)]).unwrap();
        assert_eq!(freed[0]["now"], "123-My secret paper.docx");
        assert_eq!(
            fs::read(d.join("library/123-My secret paper.docx")).unwrap(),
            b"changed"
        );
        assert!(!p.exists());
        close(Some(&a));
        let _ = fs::remove_dir_all(&d);
    }
}
