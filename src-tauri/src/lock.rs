//! The workspace lock (2.7): optional, off until you turn it on in Settings › Privacy.
//!
//! When on, everything Helium keeps about you in its data folder is encrypted at rest with one
//! random workspace key (AES-256-GCM): the data file and its `.bak`, every backup, the extracted
//! text of Library files, and pre-migration copies. The search index then lives in memory only.
//! The workspace key is kept in `lock.json` sealed twice: with a key made from your password
//! (Argon2id) and with one made from a recovery key shown once. The crypto is the Vault's (vault.rs).
//!
//! Reminders must fire while Helium is locked (your choice), so their times and titles for the
//! coming days are kept readable in `lock-reminders.json`; nothing else is.
//!
//! Only this module holds the workspace key. It is wiped when Helium locks and when it is dropped.
//! Lock order: KEY is never held while any other lock is taken.

use crate::vault::{self, Key, KEY_LEN, NONCE_LEN};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use zeroize::Zeroizing;

pub const HEADER: &str = "lock.json";
pub const PLAIN_REMINDERS: &str = "lock-reminders.json";
const FORMAT: &str = "helium-workspace-lock";
const VERSION: u64 = 1;
const AAD_PASS: &[u8] = b"helium-lock v1 password";
const AAD_RECOVERY: &[u8] = b"helium-lock v1 recovery";
const AAD_DATA: &[u8] = b"helium-lock v1 data";
const AAD_BYTES: &[u8] = b"helium-lock v1 file";
/// the data file, when locked, is a JSON object with this key (so it is still valid JSON)
pub const ENVELOPE: &str = "heliumLocked";
/// any other locked file starts with this
const BYTES_MAGIC: &[u8] = b"HWENC1\n";
const PLAIN_MAX: usize = 500;
const PLAIN_TEXT_MAX: usize = 200;

// Where the flag and the key live. In the app: process-wide. In unit tests: per thread, so lock
// tests never change what the storage, backup or search tests running beside them see.
#[cfg(not(test))]
mod slot {
    use super::Key;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Mutex;
    static ENABLED: AtomicBool = AtomicBool::new(false);
    static KEY: Mutex<Option<Key>> = Mutex::new(None);
    pub fn enabled() -> bool {
        ENABLED.load(Ordering::SeqCst)
    }
    pub fn set_enabled(on: bool) {
        ENABLED.store(on, Ordering::SeqCst);
    }
    pub fn with_key<R>(f: impl FnOnce(&mut Option<Key>) -> R) -> R {
        f(&mut KEY.lock().unwrap_or_else(|e| e.into_inner()))
    }
}

// ------------------------------------------------------------------ Windows Hello (2.9)
// A third sealed copy of the workspace key, `hello`, made from the secret Windows Hello gives
// back for `helloChallenge` (hello.rs). The password and the recovery key keep working; a new
// password or a recovery removes the Hello copy, so Hello has to be turned on again after either.

const AAD_HELLO: &[u8] = b"helium-lock v1 hello";

/// Whether Windows Hello is set up for this workspace, and its challenge.
pub fn hello_challenge(dir: &Path) -> Result<Option<Vec<u8>>, String> {
    let header = read_header(dir)?;
    if header.get("hello").is_none() {
        return Ok(None);
    }
    let c = header
        .get("helloChallenge")
        .and_then(Value::as_str)
        .and_then(|s| B64.decode(s).ok())
        .filter(|c| c.len() == crate::hello::CHALLENGE_LEN)
        .ok_or("The lock file is damaged (Windows Hello).")?;
    Ok(Some(c))
}
/// A new random challenge, for turning Hello on.
pub fn hello_new_challenge() -> Result<[u8; crate::hello::CHALLENGE_LEN], String> {
    vault::random()
}
/// Turns Hello on: the password must be right; the workspace key is sealed with `secret` too.
/// Ok(false) for a wrong password.
pub fn hello_attach(
    dir: &Path,
    password: &str,
    challenge: &[u8],
    secret: &[u8],
) -> Result<bool, String> {
    let mut header = read_header(dir)?;
    let Some(key) = vault::unwrap_key(&header, "pass", AAD_PASS, password.as_bytes())? else {
        return Ok(false);
    };
    header["hello"] = vault::wrap_key(&key, AAD_HELLO, secret, vault::kdf_now())?;
    header["helloChallenge"] = json!(B64.encode(challenge));
    write_header(dir, &header)?;
    Ok(true)
}
/// Unlocks with the secret Hello gave back. Ok(false) when it does not open the Hello copy.
pub fn hello_unlock(dir: &Path, secret: &[u8]) -> Result<bool, String> {
    let header = read_header(dir)?;
    if header.get("hello").is_none() {
        return Ok(false);
    }
    match vault::unwrap_key(&header, "hello", AAD_HELLO, secret)? {
        Some(k) => {
            set_key(Some(k));
            Ok(true)
        }
        None => Ok(false),
    }
}
/// Turns Hello off: the Hello copy and its challenge leave the lock file.
pub fn hello_detach(dir: &Path) -> Result<(), String> {
    let mut header = read_header(dir)?;
    if let Some(o) = header.as_object_mut() {
        o.remove("hello");
        o.remove("helloChallenge");
    }
    write_header(dir, &header)
}

#[cfg(test)]
mod slot {
    use super::Key;
    use std::cell::{Cell, RefCell};
    thread_local! {
        static ENABLED: Cell<bool> = const { Cell::new(false) };
        static KEY: RefCell<Option<Key>> = const { RefCell::new(None) };
    }
    pub fn enabled() -> bool {
        ENABLED.with(Cell::get)
    }
    pub fn set_enabled(on: bool) {
        ENABLED.with(|c| c.set(on));
    }
    pub fn with_key<R>(f: impl FnOnce(&mut Option<Key>) -> R) -> R {
        KEY.with(|k| f(&mut k.borrow_mut()))
    }
}
fn copy_key() -> Option<Key> {
    slot::with_key(|k| {
        k.as_ref().map(|k| {
            let mut c: Key = Zeroizing::new([0u8; KEY_LEN]);
            c.copy_from_slice(k.as_ref());
            c
        })
    })
}
/// A copy of the workspace key, wiped when dropped (lockfiles.rs seals and opens pieces with it).
pub(crate) type KeyCopy = Key;
pub(crate) fn key_copy() -> Option<KeyCopy> {
    copy_key()
}
fn set_key(k: Option<Key>) {
    slot::with_key(|slot| *slot = k);
}

/// Reads whether the lock is on. Called once at start-up, before anything is loaded.
pub fn init(dir: &Path) {
    slot::set_enabled(dir.join(HEADER).exists());
}
pub fn enabled() -> bool {
    slot::enabled()
}
pub fn unlocked() -> bool {
    slot::with_key(|k| k.is_some())
}
pub fn status() -> Value {
    json!({ "enabled": enabled(), "unlocked": unlocked() })
}
/// Forgets the workspace key: Helium is locked until the password is given again.
pub fn lock_now() {
    set_key(None);
}

// ------------------------------------------------------------------ sealing

/// The data document, sealed: `{ "heliumLocked": 1, nonce, sealed }` as JSON bytes.
pub fn seal_json(data: &Value) -> Result<Vec<u8>, String> {
    let key = copy_key().ok_or("Helium is locked.")?;
    let plain = Zeroizing::new(serde_json::to_vec(data).map_err(|e| e.to_string())?);
    let mut v = vault::seal_blob(&key, AAD_DATA, &plain)?;
    v[ENVELOPE] = json!(VERSION);
    serde_json::to_vec(&v).map_err(|e| e.to_string())
}
pub fn is_envelope(v: &Value) -> bool {
    v.get(ENVELOPE).is_some()
}
/// Opens a sealed data document. Err when locked; Ok(None) when the key does not fit (another
/// workspace's password) or the file was changed.
pub fn open_json(v: &Value) -> Result<Option<Value>, String> {
    let key = copy_key().ok_or("Helium is locked.")?;
    let Some(plain) = vault::open_blob(&key, AAD_DATA, v)? else {
        return Ok(None);
    };
    serde_json::from_slice(&plain)
        .map(Some)
        .map_err(|e| e.to_string())
}
/// Any other file's bytes, sealed: magic, nonce, then the sealed bytes.
pub fn seal_bytes(plain: &[u8]) -> Result<Vec<u8>, String> {
    let key = copy_key().ok_or("Helium is locked.")?;
    let blob = vault::seal_blob(&key, AAD_BYTES, plain)?;
    let nonce = B64
        .decode(blob["nonce"].as_str().unwrap_or_default())
        .map_err(|e| e.to_string())?;
    let sealed = B64
        .decode(blob["sealed"].as_str().unwrap_or_default())
        .map_err(|e| e.to_string())?;
    let mut out = Vec::with_capacity(BYTES_MAGIC.len() + nonce.len() + sealed.len());
    out.extend_from_slice(BYTES_MAGIC);
    out.extend_from_slice(&nonce);
    out.extend_from_slice(&sealed);
    Ok(out)
}
pub fn is_sealed_bytes(b: &[u8]) -> bool {
    b.starts_with(BYTES_MAGIC)
}
/// The plain bytes of a file that may be sealed; plain files come back as they are.
pub fn open_bytes(b: &[u8]) -> Result<Zeroizing<Vec<u8>>, String> {
    if !is_sealed_bytes(b) {
        return Ok(Zeroizing::new(b.to_vec()));
    }
    let key = copy_key().ok_or("Helium is locked.")?;
    let rest = &b[BYTES_MAGIC.len()..];
    if rest.len() < NONCE_LEN + vault::TAG {
        return Err("A locked file is damaged.".into());
    }
    let v = json!({ "nonce": B64.encode(&rest[..NONCE_LEN]), "sealed": B64.encode(&rest[NONCE_LEN..]) });
    vault::open_blob(&key, AAD_BYTES, &v)?
        .ok_or_else(|| "A locked file could not be opened (wrong key or changed).".to_string())
}
/// Writes bytes sealed when the lock is on, plain when it is off.
pub fn write_maybe_sealed(path: &Path, plain: &[u8]) -> Result<(), String> {
    let bytes = if enabled() {
        seal_bytes(plain)?
    } else {
        plain.to_vec()
    };
    vault::write_atomic(path, &bytes).map_err(|e| e.to_string())
}

// ------------------------------------------------------------------ the header

fn read_header(dir: &Path) -> Result<Value, String> {
    let bytes = fs::read(dir.join(HEADER)).map_err(|_| "The lock file is missing.".to_string())?;
    let v: Value =
        serde_json::from_slice(&bytes).map_err(|_| "The lock file is damaged.".to_string())?;
    if v.get("format").and_then(Value::as_str) != Some(FORMAT) {
        return Err("The lock file is not Helium’s.".into());
    }
    if v.get("version").and_then(Value::as_u64).unwrap_or(0) > VERSION {
        return Err(
            "This workspace was locked by a newer Helium. Update Helium to open it.".into(),
        );
    }
    Ok(v)
}
fn write_header(dir: &Path, v: &Value) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(v).map_err(|e| e.to_string())?;
    vault::write_atomic(&dir.join(HEADER), &bytes).map_err(|e| e.to_string())
}

/// Turns the lock on with `password`. Returns the recovery key, to be shown once. The caller then
/// re-saves the data (now sealed) and seals the other files with `seal_existing`.
pub fn setup(dir: &Path, password: &str) -> Result<Zeroizing<String>, String> {
    if enabled() {
        return Err("The lock is already on.".into());
    }
    vault::check_password(password)?;
    let raw: [u8; KEY_LEN] = vault::random()?;
    let key: Key = Zeroizing::new(raw);
    let rec: Zeroizing<[u8; vault::RECOVERY_BYTES]> = Zeroizing::new(vault::random()?);
    let k = vault::kdf_now();
    let header = json!({
        "format": FORMAT, "version": VERSION, "kdf": vault::kdf_json(k),
        "pass": vault::wrap_key(&key, AAD_PASS, password.as_bytes(), k)?,
        "recovery": vault::wrap_key(&key, AAD_RECOVERY, &rec[..], k)?,
    });
    write_header(dir, &header)?;
    set_key(Some(key));
    slot::set_enabled(true);
    Ok(vault::recovery_text(&rec))
}

/// Unlocks with the password. Ok(false) for a wrong password.
pub fn unlock(dir: &Path, password: &str) -> Result<bool, String> {
    let header = read_header(dir)?;
    match vault::unwrap_key(&header, "pass", AAD_PASS, password.as_bytes())? {
        Some(k) => {
            set_key(Some(k));
            Ok(true)
        }
        None => Ok(false),
    }
}
/// Unlocks with the recovery key and sets a new password. Returns a new recovery key (the old
/// one was typed in, so it is replaced). Ok(None) for a wrong recovery key.
pub fn recover(
    dir: &Path,
    recovery: &str,
    new_password: &str,
) -> Result<Option<Zeroizing<String>>, String> {
    vault::check_password(new_password)?;
    let Some(rec) = vault::recovery_bytes(recovery) else {
        return Ok(None);
    };
    let header = read_header(dir)?;
    let Some(key) = vault::unwrap_key(&header, "recovery", AAD_RECOVERY, &rec[..])? else {
        return Ok(None);
    };
    rewrap(dir, header, &key, new_password).map(Some)
}
/// A new password (the old one must be right). Returns a new recovery key.
pub fn change_password(
    dir: &Path,
    old: &str,
    new_password: &str,
) -> Result<Option<Zeroizing<String>>, String> {
    vault::check_password(new_password)?;
    let header = read_header(dir)?;
    let Some(key) = vault::unwrap_key(&header, "pass", AAD_PASS, old.as_bytes())? else {
        return Ok(None);
    };
    rewrap(dir, header, &key, new_password).map(Some)
}
fn rewrap(
    dir: &Path,
    mut header: Value,
    key: &Key,
    password: &str,
) -> Result<Zeroizing<String>, String> {
    let rec: Zeroizing<[u8; vault::RECOVERY_BYTES]> = Zeroizing::new(vault::random()?);
    let k = vault::kdf_now();
    header["pass"] = vault::wrap_key(key, AAD_PASS, password.as_bytes(), k)?;
    header["recovery"] = vault::wrap_key(key, AAD_RECOVERY, &rec[..], k)?;
    header["kdf"] = vault::kdf_json(k);
    // a new password or a recovery takes Windows Hello off: it is turned on again by choice
    if let Some(o) = header.as_object_mut() {
        o.remove("hello");
        o.remove("helloChallenge");
    }
    write_header(dir, &header)?;
    let mut c: Key = Zeroizing::new([0u8; KEY_LEN]);
    c.copy_from_slice(key.as_ref());
    set_key(Some(c));
    Ok(vault::recovery_text(&rec))
}
/// Checks the password without changing anything.
pub fn check(dir: &Path, password: &str) -> Result<bool, String> {
    let header = read_header(dir)?;
    Ok(vault::unwrap_key(&header, "pass", AAD_PASS, password.as_bytes())?.is_some())
}

// ------------------------------------------------------------------ the other files

/// The files sealed besides the data file: backups, pre-migration and damaged copies, `.bak`,
/// the Library's extracted text, Library › Code's folder and R's files. Whatever is saved with
/// `write_maybe_sealed` must be found here: `disable` opens these, and then the key is gone.
fn other_files(dir: &Path) -> Vec<PathBuf> {
    let mut out = Vec::new();
    let mut add_dir = |d: PathBuf, keep: &dyn Fn(&str) -> bool| {
        if let Ok(rd) = fs::read_dir(&d) {
            for e in rd.flatten() {
                let name = e.file_name().to_string_lossy().to_string();
                if e.file_type().is_ok_and(|t| t.is_file()) && keep(&name) {
                    out.push(e.path());
                }
            }
        }
    };
    add_dir(dir.to_path_buf(), &|n: &str| {
        n == "calendar-data.json.bak"
            || (n.starts_with("calendar-data.")
                && n.ends_with(".json")
                && n != crate::storage::DATA_FILE)
    });
    add_dir(crate::backup::dir(dir), &|n: &str| n.ends_with(".json"));
    add_dir(crate::library::dir(dir).join(".text"), &|n: &str| {
        n.ends_with(".txt")
    });
    files_below(&crate::code::root(dir), FOLDERS_DEEP, &mut out);
    files_below(&crate::rbox::files_dir(dir), FOLDERS_DEEP, &mut out);
    out
}
/// Deeper than Library › Code lets anyone go (8), so that nothing is left behind.
const FOLDERS_DEEP: usize = 12;
/// Every file in `dir` and its folders. Links are not followed.
fn files_below(dir: &Path, deep: usize, out: &mut Vec<PathBuf>) {
    for e in fs::read_dir(dir).into_iter().flatten().flatten() {
        match e.file_type() {
            Ok(t) if t.is_file() => out.push(e.path()),
            Ok(t) if t.is_dir() && deep > 0 => files_below(&e.path(), deep - 1, out),
            _ => {}
        }
    }
}
/// Helium's own data, sealed as JSON inside JSON. A .json file among the person's code is bytes like
/// any other.
fn is_json_file(dir: &Path, p: &Path) -> bool {
    p.extension().is_some_and(|e| e == "json" || e == "bak")
        && !p.starts_with(crate::code::root(dir))
        && !p.starts_with(crate::rbox::files_dir(dir))
}
/// Seals every other file (on turning the lock on). Returns how many were sealed.
pub fn seal_existing(dir: &Path) -> Result<usize, String> {
    let mut n = 0;
    for p in other_files(dir) {
        let Ok(bytes) = fs::read(&p) else { continue };
        let out = if is_json_file(dir, &p) {
            match serde_json::from_slice::<Value>(&bytes) {
                Ok(v) if is_envelope(&v) => continue,
                Ok(v) => seal_json(&v)?,
                Err(_) => continue, // not readable JSON: left as it is
            }
        } else if is_sealed_bytes(&bytes) {
            continue;
        } else {
            seal_bytes(&bytes)?
        };
        vault::write_atomic(&p, &out).map_err(|e| e.to_string())?;
        n += 1;
    }
    // the search index on disk is plain: it goes, and is kept in memory from the next start
    crate::search::remove_index_files(&dir.join(crate::search::INDEX_FILE));
    Ok(n)
}
/// Turns the lock off (the password must be right): every file is opened back to plain, then
/// the lock file is removed. The caller re-saves the data file plain afterwards.
pub fn disable(dir: &Path, password: &str) -> Result<bool, String> {
    if !unlock(dir, password)? {
        return Ok(false);
    }
    for p in other_files(dir) {
        let Ok(bytes) = fs::read(&p) else { continue };
        let out = if is_json_file(dir, &p) {
            match serde_json::from_slice::<Value>(&bytes) {
                Ok(v) if is_envelope(&v) => match open_json(&v)? {
                    Some(plain) => serde_json::to_vec(&plain).map_err(|e| e.to_string())?,
                    None => continue, // another workspace's backup: left sealed
                },
                _ => continue,
            }
        } else if is_sealed_bytes(&bytes) {
            match open_bytes(&bytes) {
                Ok(b) => b.to_vec(),
                Err(_) => continue,
            }
        } else {
            continue;
        };
        vault::write_atomic(&p, &out).map_err(|e| e.to_string())?;
    }
    slot::set_enabled(false);
    fs::remove_file(dir.join(HEADER)).map_err(|e| e.to_string())?;
    let _ = fs::remove_file(dir.join(PLAIN_REMINDERS));
    Ok(true)
}

// ------------------------------------------------------------------ reminders kept readable

/// Keeps the coming reminders readable for the lock screen: `[{ at, title, body }]`, cleaned.
pub fn set_plain_reminders(dir: &Path, list: &Value) -> Result<usize, String> {
    if !enabled() {
        let _ = fs::remove_file(dir.join(PLAIN_REMINDERS));
        return Ok(0);
    }
    let clean = |v: &Value, max: usize| -> String {
        v.as_str()
            .unwrap_or_default()
            .chars()
            .filter(|c| !c.is_control())
            .take(max)
            .collect()
    };
    let out: Vec<Value> = list
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|r| {
                    let at = r.get("at").and_then(Value::as_f64).filter(|t| t.is_finite() && *t > 0.0)?;
                    Some(json!({ "at": at, "title": clean(&r["title"], PLAIN_TEXT_MAX), "body": clean(&r["body"], PLAIN_TEXT_MAX) }))
                })
                .take(PLAIN_MAX)
                .collect()
        })
        .unwrap_or_default();
    let n = out.len();
    let bytes = serde_json::to_vec(&out).map_err(|e| e.to_string())?;
    vault::write_atomic(&dir.join(PLAIN_REMINDERS), &bytes).map_err(|e| e.to_string())?;
    Ok(n)
}
pub fn plain_reminders(dir: &Path) -> Value {
    fs::read(dir.join(PLAIN_REMINDERS))
        .ok()
        .and_then(|b| serde_json::from_slice::<Value>(&b).ok())
        .filter(Value::is_array)
        .unwrap_or_else(|| json!([]))
}

#[cfg(test)]
pub(crate) fn reset_for_tests() {
    slot::set_enabled(false);
    lock_now();
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d =
            std::env::temp_dir().join(format!("helium-lock-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).expect("dir");
        d
    }

    /// 3.6: code files are sealed when saved with the lock on, so turning it off must open them
    /// before the key goes. It did not, and they could never be read again.
    #[test]
    fn code_and_r_files_survive_turning_the_lock_off() {
        reset_for_tests();
        let d = tmp("code");
        fs::create_dir_all(d.join("code/sub")).expect("dir");
        fs::create_dir_all(d.join("r/files")).expect("dir");
        fs::write(d.join("code/old.R"), b"was here before").expect("w");
        setup(&d, "correct horse").expect("setup");
        assert_eq!(
            seal_existing(&d).expect("seal"),
            1,
            "older code is sealed too"
        );
        let place = crate::code::Place::helium(&d);
        crate::code::write(&place, "sub/new.R", "mean(1:3)").expect("write");
        crate::code::write(&place, "data.json", "[1,2").expect("half a JSON file is code too");
        write_maybe_sealed(&d.join("r/files/a.csv"), b"x,y").expect("write");
        let raw = fs::read(d.join("code/sub/new.R")).expect("r");
        assert!(is_sealed_bytes(&raw), "sealed while the lock is on");
        assert!(disable(&d, "correct horse").expect("ok"));
        assert_eq!(fs::read(d.join("code/sub/new.R")).expect("r"), b"mean(1:3)");
        assert_eq!(fs::read(d.join("code/data.json")).expect("r"), b"[1,2");
        assert_eq!(
            fs::read(d.join("code/old.R")).expect("r"),
            b"was here before"
        );
        assert_eq!(fs::read(d.join("r/files/a.csv")).expect("r"), b"x,y");
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn setup_unlock_lock_recover_change_and_disable() {
        reset_for_tests();
        let d = tmp("cycle");
        fs::create_dir_all(d.join("backups")).expect("dir");
        fs::create_dir_all(d.join("library/.text")).expect("dir");
        fs::write(
            d.join("backups/helium-auto-1Z.json"),
            br#"{"events":[{"title":"secret"}]}"#,
        )
        .expect("w");
        fs::write(d.join("library/.text/a.pdf.txt"), b"ribosome secret text").expect("w");
        assert!(vault::check_password("short").is_err());
        let rec = setup(&d, "correct horse").expect("setup");
        assert!(enabled() && unlocked() && rec.len() > 30);
        assert!(setup(&d, "another one").is_err(), "only once");
        assert_eq!(seal_existing(&d).expect("seal"), 2);
        let b = fs::read(d.join("backups/helium-auto-1Z.json")).expect("r");
        assert!(
            !String::from_utf8_lossy(&b).contains("secret"),
            "the backup is sealed"
        );
        let t = fs::read(d.join("library/.text/a.pdf.txt")).expect("r");
        assert!(is_sealed_bytes(&t) && !String::from_utf8_lossy(&t).contains("secret"));
        assert_eq!(&open_bytes(&t).expect("open")[..], b"ribosome secret text");
        // data round trip
        let data = json!({ "events": [{ "title": "Lab meeting" }] });
        let sealed = seal_json(&data).expect("seal json");
        assert!(!String::from_utf8_lossy(&sealed).contains("Lab meeting"));
        let env: Value = serde_json::from_slice(&sealed).expect("still json");
        assert!(is_envelope(&env));
        assert_eq!(open_json(&env).expect("open").expect("fits"), data);
        // locked: nothing opens, nothing seals
        lock_now();
        assert!(
            !unlocked()
                && open_json(&env).is_err()
                && seal_json(&data).is_err()
                && open_bytes(&t).is_err()
        );
        assert!(!unlock(&d, "wrong password").expect("ok"));
        assert!(unlock(&d, "correct horse").expect("ok"));
        assert_eq!(open_json(&env).expect("open").expect("fits"), data);
        // recovery sets a new password and gives a new recovery key
        lock_now();
        assert!(
            recover(&d, "AAAA-BBBB", "new password 1")
                .expect("ok")
                .is_none(),
            "wrong recovery key"
        );
        let rec2 = recover(&d, &rec, "new password 1")
            .expect("ok")
            .expect("right key");
        assert!(unlocked() && *rec2 != *rec);
        lock_now();
        assert!(
            !unlock(&d, "correct horse").expect("ok"),
            "the old password no longer works"
        );
        assert!(unlock(&d, "new password 1").expect("ok"));
        assert!(change_password(&d, "nope nope", "third password")
            .expect("ok")
            .is_none());
        assert!(change_password(&d, "new password 1", "third password")
            .expect("ok")
            .is_some());
        assert!(check(&d, "third password").expect("ok"));
        // reminders kept readable, cleaned
        let n = set_plain_reminders(&d, &json!([{ "at": 1.0e12, "title": "Lab\u{0007} at 3", "body": "x" }, { "at": -1, "title": "bad" }, { "title": "no time" }])).expect("w");
        assert_eq!(n, 1);
        assert_eq!(plain_reminders(&d)[0]["title"], "Lab at 3");
        // off again: files open back to plain, the lock file goes
        assert!(!disable(&d, "wrong one").expect("ok"));
        assert!(disable(&d, "third password").expect("ok"));
        assert!(!enabled() && !d.join(HEADER).exists() && !d.join(PLAIN_REMINDERS).exists());
        assert!(String::from_utf8_lossy(
            &fs::read(d.join("backups/helium-auto-1Z.json")).expect("r")
        )
        .contains("secret"));
        assert_eq!(
            fs::read(d.join("library/.text/a.pdf.txt")).expect("r"),
            b"ribosome secret text"
        );
        reset_for_tests();
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn damaged_or_foreign_files_are_refused() {
        reset_for_tests();
        let d = tmp("bad");
        setup(&d, "correct horse").expect("setup");
        let sealed = seal_bytes(b"hello").expect("seal");
        let mut changed = sealed.clone();
        let last = changed.len() - 1;
        changed[last] ^= 1;
        assert!(open_bytes(&changed).is_err(), "a changed byte is caught");
        assert!(
            open_bytes(&sealed[..BYTES_MAGIC.len() + 3]).is_err(),
            "too short"
        );
        assert_eq!(
            &open_bytes(b"plain text").expect("plain")[..],
            b"plain text",
            "plain files pass through"
        );
        fs::write(d.join(HEADER), b"{\"format\":\"other\"}").expect("w");
        assert!(unlock(&d, "correct horse").is_err());
        fs::write(
            d.join(HEADER),
            br#"{"format":"helium-workspace-lock","version":99}"#,
        )
        .expect("w");
        assert!(unlock(&d, "correct horse").unwrap_err().contains("newer"));
        reset_for_tests();
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn windows_hello_is_a_third_key_and_a_new_password_takes_it_off() {
        let dir = std::env::temp_dir().join(format!("helium-lock-hello-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let _rec = setup(&dir, "correct horse battery").unwrap();
        assert!(
            hello_challenge(&dir).unwrap().is_none(),
            "off until turned on"
        );
        let challenge = hello_new_challenge().unwrap();
        let secret = [9u8; 32];
        assert!(
            !hello_attach(&dir, "wrong password", &challenge, &secret).unwrap(),
            "the password comes first"
        );
        assert!(hello_attach(&dir, "correct horse battery", &challenge, &secret).unwrap());
        assert_eq!(hello_challenge(&dir).unwrap().unwrap(), challenge.to_vec());
        lock_now();
        assert!(
            !hello_unlock(&dir, &[8u8; 32]).unwrap(),
            "another secret does not open it"
        );
        assert!(!unlocked());
        assert!(hello_unlock(&dir, &secret).unwrap());
        assert!(unlocked(), "Hello unlocks instead of the password");
        assert!(
            unlock(&dir, "correct horse battery").unwrap(),
            "and the password still works"
        );
        // a new password takes Hello off
        change_password(&dir, "correct horse battery", "new horse battery")
            .unwrap()
            .unwrap();
        assert!(hello_challenge(&dir).unwrap().is_none());
        assert!(!hello_unlock(&dir, &secret).unwrap());
        // on again, then off
        assert!(hello_attach(&dir, "new horse battery", &challenge, &secret).unwrap());
        hello_detach(&dir).unwrap();
        assert!(hello_challenge(&dir).unwrap().is_none());
        let _ = fs::remove_dir_all(&dir);
    }
}
