//! The vault (Library › Vault) and locked files: files encrypted on this computer with a key made
//! from a password. Format, threads and decisions: docs/VAULT.md and decision 011.
//!
//! Only this module ever holds a key or a password. The page gets names, sizes and, for viewing,
//! decrypted bytes. Keys are wiped (`zeroize`) when the vault locks and whenever they are dropped.

use aws_lc_rs::aead::{Aad, LessSafeKey, Nonce, UnboundKey, AES_256_GCM};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde_json::{json, Value};
use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use zeroize::{Zeroize, Zeroizing};

/// Plain bytes per sealed piece. Every piece but the last is exactly this plus the tag.
pub const PIECE: usize = 1 << 20;
pub(crate) const TAG: usize = 16;
pub(crate) const KEY_LEN: usize = 32;
const SALT_LEN: usize = 16;
pub(crate) const NONCE_LEN: usize = 12;
pub(crate) const PREFIX_LEN: usize = 8;
/// `vault.json` versions this build reads
const FORMAT_VERSION: u64 = 1;
const FORMAT_NAME: &str = "helium-vault";
const FILE_MAGIC: &[u8; 4] = b"HWV1";
const LOCK_MAGIC: &[u8] = b"HWLOCK1\n";
/// the end of a locked file's one-line header must come within this many bytes
const LOCK_HEADER_MAX: usize = 1024;
/// biggest file the vault or Lock a file takes
pub const MAX_FILE: u64 = 8 << 30;
/// biggest file shown in the app from memory
pub const VIEW_MAX: u64 = 300 << 20;
const MAX_FILES: usize = 10_000;
const NAME_MAX: usize = 255;
pub const MIN_PASSWORD: usize = 8;
const MAX_PASSWORD: usize = 1024;
/// how often the watcher looks at whether the vault should lock itself
const WATCH_EVERY: Duration = Duration::from_secs(30);
/// default auto-lock time
pub const IDLE_DEFAULT: Duration = Duration::from_secs(10 * 60);
const IDLE_MAX_MIN: u64 = 240;
/// the folder (in the system's temporary folder) for copies opened in other programs
const OPEN_DIR: &str = "helium-vault-open";
pub(crate) const RECOVERY_BYTES: usize = 20;
const CROCKFORD: &[u8; 32] = b"0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/// Argon2id settings, kept with each vault and locked file so they can be raised later.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Kdf {
    /// memory in KiB
    m: u32,
    t: u32,
    p: u32,
}
/// 64 MiB, 3 passes, 1 lane: about half a second on an ordinary laptop (decision 011)
const KDF: Kdf = Kdf {
    m: 64 * 1024,
    t: 3,
    p: 1,
};
/// settings read from a file are refused above these, so a crafted file cannot exhaust memory
const KDF_M_MAX: u32 = 1024 * 1024;
const KDF_T_MAX: u32 = 20;
const KDF_P_MAX: u32 = 16;

/// The settings new vaults and locked files get. Unit tests use tiny ones so they run fast;
/// the files record what they used, so reading never depends on this.
pub(crate) fn kdf_now() -> Kdf {
    if cfg!(test) {
        Kdf { m: 64, t: 1, p: 1 }
    } else {
        KDF
    }
}

pub(crate) type Key = Zeroizing<[u8; KEY_LEN]>;

/// One file in the open vault. `key` is wiped when the entry is dropped.
struct Entry {
    id: String,
    name: String,
    size: u64,
    kind: &'static str,
    added: u64,
    key: Key,
}

/// The unlocked vault: its key and its list.
struct Open {
    dir: PathBuf,
    key: Key,
    files: Vec<Entry>,
    used: Instant,
}

/// The vault's state, kept in the app's state. The lock is held for the whole of each call, so
/// list writes never interleave. Lock order: this is never taken while another app lock is held.
pub struct Vault {
    open: Mutex<Option<Open>>,
    idle: Mutex<Duration>,
    /// closing this channel stops the watcher thread
    stop: Mutex<Option<Sender<()>>>,
    /// files the user last picked for Lock a file / Unlock a file; the page refers to them by
    /// number, so it can never name a path itself
    picked: Mutex<Vec<PathBuf>>,
}

impl Default for Vault {
    fn default() -> Self {
        Vault {
            open: Mutex::new(None),
            idle: Mutex::new(IDLE_DEFAULT),
            stop: Mutex::new(None),
            picked: Mutex::new(Vec::new()),
        }
    }
}

/// How often the watcher looks. Scripted tests (`CAL_TEST_VAULT_FAST`) look every 200 ms and
/// count the auto-lock time in seconds, so the test does not wait minutes.
fn watch_every() -> Duration {
    #[cfg(feature = "e2e")]
    if std::env::var_os("CAL_TEST_VAULT_FAST").is_some() {
        return Duration::from_millis(200);
    }
    WATCH_EVERY
}
/// Seconds in one unit of the auto-lock setting: a minute, or a second in fast scripted tests
fn idle_unit() -> u64 {
    #[cfg(feature = "e2e")]
    if std::env::var_os("CAL_TEST_VAULT_FAST").is_some() {
        return 1;
    }
    60
}

fn guard<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    // a panic elsewhere while holding the lock leaves plain data; carry on with it
    m.lock().unwrap_or_else(|e| e.into_inner())
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// The vault's folder inside the app's data folder
pub fn dir(data: &Path) -> PathBuf {
    data.join("vault")
}
fn header_path(vdir: &Path) -> PathBuf {
    vdir.join("vault.json")
}
fn file_path(vdir: &Path, id: &str) -> PathBuf {
    vdir.join(format!("{id}.hwv"))
}
/// The folder for copies opened in other programs (cleared on lock, exit and start)
pub fn open_dir() -> PathBuf {
    std::env::temp_dir().join(OPEN_DIR)
}

// ---------------------------------------------------------------- primitives

pub(crate) fn random<const N: usize>() -> Result<[u8; N], String> {
    let mut b = [0u8; N];
    aws_lc_rs::rand::fill(&mut b).map_err(|_| "The system gave no random numbers.".to_string())?;
    Ok(b)
}
fn new_id() -> Result<String, String> {
    let b: [u8; 16] = random()?;
    Ok(b.iter().map(|x| format!("{x:02x}")).collect())
}
pub(crate) fn aead(key: &[u8; KEY_LEN]) -> Result<LessSafeKey, String> {
    UnboundKey::new(&AES_256_GCM, key)
        .map(LessSafeKey::new)
        .map_err(|_| "The encryption library refused the key.".to_string())
}
pub(crate) fn derive(secret: &[u8], salt: &[u8], k: Kdf) -> Result<Key, String> {
    if k.m > KDF_M_MAX || k.t > KDF_T_MAX || k.p > KDF_P_MAX {
        return Err("This file asks for more memory or time than the app allows.".into());
    }
    let params = argon2::Params::new(k.m, k.t, k.p, Some(KEY_LEN))
        .map_err(|e| format!("Bad key settings: {e}"))?;
    let a = argon2::Argon2::new(argon2::Algorithm::Argon2id, argon2::Version::V0x13, params);
    let mut out: Key = Zeroizing::new([0u8; KEY_LEN]);
    a.hash_password_into(secret, salt, out.as_mut())
        .map_err(|e| format!("Could not make the key: {e}"))?;
    Ok(out)
}
pub(crate) fn kdf_json(k: Kdf) -> Value {
    json!({ "alg": "argon2id", "m": k.m, "t": k.t, "p": k.p })
}
pub(crate) fn kdf_from(v: &Value) -> Result<Kdf, String> {
    let n = |name: &str| {
        v.get(name)
            .and_then(Value::as_u64)
            .and_then(|x| u32::try_from(x).ok())
            .ok_or_else(|| "The key settings are missing.".to_string())
    };
    if v.get("alg")
        .and_then(Value::as_str)
        .is_some_and(|a| a != "argon2id")
    {
        return Err("This was made with a key method this version does not know.".into());
    }
    Ok(Kdf {
        m: n("m")?,
        t: n("t")?,
        p: n("p")?,
    })
}
fn b64(v: &Value, name: &str) -> Result<Vec<u8>, String> {
    v.get(name)
        .and_then(Value::as_str)
        .and_then(|s| B64.decode(s).ok())
        .ok_or_else(|| format!("The vault file is damaged ({name})."))
}

/// Seals `plain` with a fresh random nonce: `{ nonce, sealed }`
pub(crate) fn seal_blob(key: &[u8; KEY_LEN], aad: &[u8], plain: &[u8]) -> Result<Value, String> {
    let nonce: [u8; NONCE_LEN] = random()?;
    let mut buf = Zeroizing::new(Vec::with_capacity(plain.len() + TAG));
    buf.extend_from_slice(plain);
    aead(key)?
        .seal_in_place_append_tag(
            Nonce::assume_unique_for_key(nonce),
            Aad::from(aad),
            &mut *buf,
        )
        .map_err(|_| "Could not encrypt.".to_string())?;
    Ok(json!({ "nonce": B64.encode(nonce), "sealed": B64.encode(&*buf) }))
}
/// Opens a `{ nonce, sealed }`; None when the key is wrong or the data was changed
pub(crate) fn open_blob(
    key: &[u8; KEY_LEN],
    aad: &[u8],
    v: &Value,
) -> Result<Option<Zeroizing<Vec<u8>>>, String> {
    let nonce = b64(v, "nonce")?;
    let mut buf = Zeroizing::new(b64(v, "sealed")?);
    let nonce = Nonce::try_assume_unique_for_key(&nonce)
        .map_err(|_| "The vault file is damaged (nonce).".to_string())?;
    let Ok(plain) = aead(key)?.open_in_place(nonce, Aad::from(aad), &mut buf) else {
        return Ok(None);
    };
    let len = plain.len();
    buf.truncate(len);
    Ok(Some(buf))
}

/// Writes `bytes` to `path` safely: a temporary file, flushed to disk, then renamed over it.
pub(crate) fn write_atomic(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let tmp = path.with_extension("tmp");
    {
        let mut f = File::create(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
    }
    fs::rename(&tmp, path)
}

/// Fills `buf` from `r` until it is full or the input ends; returns how much was read.
fn read_full(r: &mut impl Read, buf: &mut [u8]) -> io::Result<usize> {
    let mut at = 0;
    while at < buf.len() {
        match r.read(&mut buf[at..]) {
            Ok(0) => break,
            Ok(n) => at += n,
            Err(e) if e.kind() == io::ErrorKind::Interrupted => {}
            Err(e) => return Err(e),
        }
    }
    Ok(at)
}

fn piece_nonce(prefix: &[u8; PREFIX_LEN], n: u32) -> Nonce {
    let mut b = [0u8; NONCE_LEN];
    b[..PREFIX_LEN].copy_from_slice(prefix);
    b[PREFIX_LEN..].copy_from_slice(&n.to_be_bytes());
    Nonce::assume_unique_for_key(b)
}
fn piece_aad(head: &[u8], n: u32, last: bool) -> Vec<u8> {
    let mut a = Vec::with_capacity(head.len() + 5);
    a.extend_from_slice(head);
    a.extend_from_slice(&n.to_be_bytes());
    a.push(u8::from(last));
    a
}

/// Seals everything `r` gives into pieces on `w` (2.9: Library files under the workspace lock use
/// the same pieces, lockfiles.rs).
pub(crate) fn seal_pieces(
    key: &[u8; KEY_LEN],
    prefix: &[u8; PREFIX_LEN],
    head: &[u8],
    r: &mut impl Read,
    w: &mut impl Write,
) -> Result<u64, String> {
    seal_stream(key, prefix, head, r, w)
}
/// Opens one piece in place (its bytes and tag in `buf`): what lets a sealed video seek.
pub(crate) fn open_piece<'a>(
    key: &[u8; KEY_LEN],
    prefix: &[u8; PREFIX_LEN],
    head: &[u8],
    n: u32,
    last: bool,
    buf: &'a mut [u8],
) -> Result<&'a [u8], String> {
    aead(key)?
        .open_in_place(
            piece_nonce(prefix, n),
            Aad::from(piece_aad(head, n, last)),
            buf,
        )
        .map(|p| &*p)
        .map_err(|_| "This file is damaged or was changed, so it was not opened.".to_string())
}

/// Seals everything `r` gives into pieces on `w`; returns the plain length.
fn seal_stream(
    key: &[u8; KEY_LEN],
    prefix: &[u8; PREFIX_LEN],
    head: &[u8],
    r: &mut impl Read,
    w: &mut impl Write,
) -> Result<u64, String> {
    let k = aead(key)?;
    let mut buf = Zeroizing::new(vec![0u8; PIECE + TAG]);
    let mut total = 0u64;
    let mut n: u32 = 0;
    loop {
        let len =
            read_full(r, &mut buf[..PIECE]).map_err(|e| format!("Could not read the file: {e}"))?;
        total += len as u64;
        if total > MAX_FILE {
            return Err("The file is bigger than 8 GB.".into());
        }
        let last = len < PIECE;
        let (piece, tag_room) = buf.split_at_mut(len);
        let tag = k
            .seal_in_place_separate_tag(
                piece_nonce(prefix, n),
                Aad::from(piece_aad(head, n, last)),
                piece,
            )
            .map_err(|_| "Could not encrypt.".to_string())?;
        tag_room[..TAG].copy_from_slice(tag.as_ref());
        w.write_all(&buf[..len + TAG])
            .map_err(|e| format!("Could not write: {e}"))?;
        if last {
            return Ok(total);
        }
        n = n.checked_add(1).ok_or("The file is too big.")?;
    }
}

/// Opens the pieces on `r` into `w`; fails (without having shown anything wrong) when a piece
/// was changed, swapped, dropped or cut short.
fn open_stream(
    key: &[u8; KEY_LEN],
    prefix: &[u8; PREFIX_LEN],
    head: &[u8],
    r: &mut impl Read,
    w: &mut impl Write,
) -> Result<u64, String> {
    const DAMAGED: &str = "This file is damaged or was changed, so it was not opened.";
    let k = aead(key)?;
    let mut buf = Zeroizing::new(vec![0u8; PIECE + TAG]);
    let mut total = 0u64;
    let mut n: u32 = 0;
    loop {
        let len = read_full(r, &mut buf).map_err(|e| format!("Could not read the file: {e}"))?;
        if len < TAG {
            return Err(DAMAGED.into());
        }
        let last = len < PIECE + TAG;
        let plain = k
            .open_in_place(
                piece_nonce(prefix, n),
                Aad::from(piece_aad(head, n, last)),
                &mut buf[..len],
            )
            .map_err(|_| DAMAGED.to_string())?;
        total += plain.len() as u64;
        w.write_all(plain)
            .map_err(|e| format!("Could not write: {e}"))?;
        if last {
            let mut one = [0u8; 1];
            if read_full(r, &mut one).map_err(|e| e.to_string())? != 0 {
                return Err(DAMAGED.into());
            }
            return Ok(total);
        }
        n = n.checked_add(1).ok_or(DAMAGED)?;
    }
}

fn file_head(id: &str) -> Vec<u8> {
    [b"helium-vault-file".as_slice(), id.as_bytes()].concat()
}

/// What the page does with a file: show a PDF, a picture or text in the app, or nothing.
fn kind_of(name: &str) -> &'static str {
    let ext = Path::new(name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    match ext.as_str() {
        "pdf" => "pdf",
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "bmp" => "image",
        "txt" | "md" | "csv" | "json" | "log" | "tsv" => "text",
        _ => "other",
    }
}

/// A name that is safe as a file name on Windows and macOS (no folders, no reserved characters).
fn clean_name(name: &str) -> String {
    let mut s: String = name
        .chars()
        .map(|c| {
            if c.is_control() || r#"<>:"/\|?*"#.contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    s = s.trim().trim_matches('.').trim().to_string();
    if s.is_empty() {
        s = "file".into();
    }
    if s.chars().count() > NAME_MAX {
        s = s.chars().take(NAME_MAX).collect();
    }
    s
}

pub(crate) fn check_password(p: &str) -> Result<(), String> {
    let n = p.chars().count();
    if n < MIN_PASSWORD {
        return Err(format!("Use at least {MIN_PASSWORD} characters."));
    }
    if p.len() > MAX_PASSWORD {
        return Err("That password is too long.".into());
    }
    Ok(())
}

// ---------------------------------------------------------------- recovery key

/// 20 random bytes as 32 Crockford base32 characters in groups of four: ABCD-EFGH-…
pub(crate) fn recovery_text(bytes: &[u8; RECOVERY_BYTES]) -> Zeroizing<String> {
    let mut out = Zeroizing::new(String::with_capacity(40));
    let mut acc: u64 = 0;
    let mut bits = 0;
    let mut count = 0;
    for &b in bytes {
        acc = (acc << 8) | u64::from(b);
        bits += 8;
        while bits >= 5 {
            bits -= 5;
            if count > 0 && count % 4 == 0 {
                out.push('-');
            }
            out.push(CROCKFORD[((acc >> bits) & 31) as usize] as char);
            count += 1;
        }
    }
    acc.zeroize();
    out
}
/// Reads a recovery key as typed: any case, with or without dashes and spaces, O for 0, I/L for 1.
pub(crate) fn recovery_bytes(text: &str) -> Option<Zeroizing<[u8; RECOVERY_BYTES]>> {
    let mut out = Zeroizing::new([0u8; RECOVERY_BYTES]);
    let mut acc: u64 = 0;
    let mut bits = 0;
    let mut at = 0;
    for c in text.chars() {
        if c == '-' || c.is_whitespace() {
            continue;
        }
        let c = match c.to_ascii_uppercase() {
            'O' => '0',
            'I' | 'L' => '1',
            x => x,
        };
        let v = CROCKFORD.iter().position(|&x| x as char == c)? as u64;
        acc = (acc << 5) | v;
        bits += 5;
        if bits >= 8 {
            bits -= 8;
            if at >= RECOVERY_BYTES {
                return None;
            }
            out[at] = (acc >> bits) as u8;
            at += 1;
        }
    }
    acc.zeroize();
    (at == RECOVERY_BYTES).then_some(out)
}

// ---------------------------------------------------------------- the vault header and list

const AAD_PASS: &[u8] = b"helium-vault v1 password";
const AAD_RECOVERY: &[u8] = b"helium-vault v1 recovery";
const AAD_INDEX: &[u8] = b"helium-vault v1 index";

fn read_header(vdir: &Path) -> Result<Option<Value>, String> {
    let bytes = match fs::read(header_path(vdir)) {
        Ok(b) => b,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(format!("Could not read the vault: {e}")),
    };
    let v: Value =
        serde_json::from_slice(&bytes).map_err(|_| "The vault file is damaged.".to_string())?;
    if v.get("format").and_then(Value::as_str) != Some(FORMAT_NAME) {
        return Err("The vault file is damaged (format).".into());
    }
    let ver = v.get("version").and_then(Value::as_u64).unwrap_or(0);
    if ver > FORMAT_VERSION {
        return Err("This vault was made by a newer version of Helium Workspace. Update the app to open it.".into());
    }
    Ok(Some(v))
}

/// Seals the list with the vault key, in a buffer that is wiped afterwards.
fn seal_index(key: &[u8; KEY_LEN], files: &[Entry]) -> Result<Value, String> {
    let mut list = Vec::with_capacity(files.len());
    for e in files {
        list.push(json!({
            "id": e.id, "name": e.name, "size": e.size, "kind": e.kind, "added": e.added,
            "key": B64.encode(&e.key[..]),
        }));
    }
    let mut v = json!({ "files": list });
    let plain = Zeroizing::new(serde_json::to_vec(&v).map_err(|e| e.to_string())?);
    wipe_keys(&mut v);
    seal_blob(key, AAD_INDEX, &plain)
}
/// Wipes the key strings in a list read or built as JSON
fn wipe_keys(v: &mut Value) {
    if let Some(files) = v.get_mut("files").and_then(Value::as_array_mut) {
        for f in files {
            if let Some(Value::String(s)) = f.get_mut("key") {
                s.zeroize();
            }
        }
    }
}
fn open_index(key: &[u8; KEY_LEN], header: &Value) -> Result<Vec<Entry>, String> {
    let blob = header
        .get("index")
        .ok_or("The vault file is damaged (list).")?;
    let plain =
        open_blob(key, AAD_INDEX, blob)?.ok_or("The vault's list is damaged or was changed.")?;
    let mut v: Value =
        serde_json::from_slice(&plain).map_err(|_| "The vault's list is damaged.".to_string())?;
    let mut out = Vec::new();
    for f in v
        .get("files")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .take(MAX_FILES)
    {
        let s = |k: &str| f.get(k).and_then(Value::as_str).unwrap_or("").to_string();
        let mut raw = Zeroizing::new(
            f.get("key")
                .and_then(Value::as_str)
                .and_then(|k| B64.decode(k).ok())
                .unwrap_or_default(),
        );
        let id = s("id");
        if raw.len() != KEY_LEN || id.is_empty() || !id.chars().all(|c| c.is_ascii_hexdigit()) {
            raw.zeroize();
            continue;
        }
        let mut key: Key = Zeroizing::new([0u8; KEY_LEN]);
        key.copy_from_slice(&raw);
        let name = clean_name(&s("name"));
        out.push(Entry {
            kind: kind_of(&name),
            name,
            id,
            size: f.get("size").and_then(Value::as_u64).unwrap_or(0),
            added: f.get("added").and_then(Value::as_u64).unwrap_or(0),
            key,
        });
    }
    wipe_keys(&mut v);
    Ok(out)
}

impl Open {
    /// Writes the list into `vault.json`, keeping the sealed keys as they are.
    fn save(&self) -> Result<(), String> {
        let mut header = read_header(&self.dir)?.ok_or("The vault file is missing.")?;
        header["index"] = seal_index(&self.key, &self.files)?;
        let bytes = serde_json::to_vec_pretty(&header).map_err(|e| e.to_string())?;
        write_atomic(&header_path(&self.dir), &bytes)
            .map_err(|e| format!("Could not save the vault's list: {e}"))
    }
    fn entry(&self, id: &str) -> Result<&Entry, String> {
        self.files
            .iter()
            .find(|e| e.id == id)
            .ok_or_else(|| "That file is not in the vault.".to_string())
    }
    fn list(&self) -> Value {
        let mut files: Vec<Value> = self
            .files
            .iter()
            .map(|e| {
                json!({
                    "id": e.id, "name": e.name, "size": e.size, "kind": e.kind, "added": e.added,
                    "missing": !file_path(&self.dir, &e.id).exists(),
                })
            })
            .collect();
        files.sort_by(|a, b| b["added"].as_u64().cmp(&a["added"].as_u64()));
        Value::Array(files)
    }
    /// Removes files left by an add that stopped part way: `.part` files and sealed files with no
    /// list entry (their key was never saved, so nothing can open them).
    fn clean_strays(&self) {
        let Ok(rd) = fs::read_dir(&self.dir) else {
            return;
        };
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            let stray = if let Some(id) = name.strip_suffix(".hwv") {
                !self.files.iter().any(|f| f.id == id)
            } else {
                name.ends_with(".hwv.part")
            };
            if stray {
                let _ = fs::remove_file(e.path());
            }
        }
    }
}

// ---------------------------------------------------------------- the vault's calls

impl Vault {
    /// Starts the thread that locks the vault when it has not been used for the auto-lock time.
    /// `on_lock` tells the page. The thread stops when `shutdown` closes its channel.
    pub fn start_watcher(self: &Arc<Self>, on_lock: impl Fn() + Send + 'static) {
        let (tx, rx) = mpsc::channel::<()>();
        *guard(&self.stop) = Some(tx);
        let me = Arc::clone(self);
        let spawned = std::thread::Builder::new()
            .name("vault-watch".into())
            .spawn(move || {
                // wakes on each tick; a closed channel (the app is exiting) ends the thread
                while let Ok(()) | Err(RecvTimeoutError::Timeout) = rx.recv_timeout(watch_every()) {
                    let idle = *guard(&me.idle);
                    if idle.is_zero() {
                        continue;
                    }
                    let due = guard(&me.open)
                        .as_ref()
                        .is_some_and(|o| o.used.elapsed() >= idle);
                    if due {
                        me.lock();
                        on_lock();
                    }
                }
            });
        if let Err(e) = spawned {
            eprintln!("vault: the auto-lock watcher could not start: {e}");
        }
    }
    /// On exit: wipes the key, deletes opened copies and stops the watcher.
    pub fn shutdown(&self) {
        self.lock();
        guard(&self.stop).take();
    }

    /// Keeps the files just picked; returns their names, in order.
    pub fn set_picked(&self, paths: Vec<PathBuf>) -> Vec<String> {
        let names = paths
            .iter()
            .map(|p| {
                p.file_name()
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_default()
            })
            .collect();
        *guard(&self.picked) = paths;
        names
    }
    /// Adds a file the app wrote (Lock / Unlock a file) to the list, so it can be shown; its number
    pub fn remember(&self, p: PathBuf) -> usize {
        let mut g = guard(&self.picked);
        g.push(p);
        g.len() - 1
    }
    /// A file from the last pick
    pub fn picked(&self, i: usize) -> Result<PathBuf, String> {
        guard(&self.picked)
            .get(i)
            .cloned()
            .ok_or_else(|| "Pick the file again.".to_string())
    }

    /// Auto-lock after `minutes` unused (0: never), at most 4 hours.
    pub fn set_idle(&self, minutes: u64) {
        *guard(&self.idle) = Duration::from_secs(minutes.min(IDLE_MAX_MIN) * idle_unit());
    }

    /// `{ exists, open, files?, idleMin }`
    pub fn status(&self, data: &Path) -> Result<Value, String> {
        let vdir = dir(data);
        let exists = read_header(&vdir)?.is_some();
        let mut g = guard(&self.open);
        let idle_min = guard(&self.idle).as_secs() / idle_unit();
        Ok(match g.as_mut() {
            Some(o) => {
                o.used = Instant::now();
                json!({ "exists": true, "open": true, "files": o.list(), "idleMin": idle_min })
            }
            None => json!({ "exists": exists, "open": false, "idleMin": idle_min }),
        })
    }

    /// Makes a new vault and opens it; returns the recovery key, shown once.
    pub fn create(
        &self,
        data: &Path,
        password: Zeroizing<String>,
    ) -> Result<Zeroizing<String>, String> {
        check_password(&password)?;
        let vdir = dir(data);
        if read_header(&vdir)?.is_some() {
            return Err("There is already a vault here.".into());
        }
        fs::create_dir_all(&vdir).map_err(|e| format!("Could not make the vault folder: {e}"))?;
        let key: Key = Zeroizing::new(random()?);
        let recovery: Zeroizing<[u8; RECOVERY_BYTES]> = Zeroizing::new(random()?);
        let k = kdf_now();
        let pass = wrap_key(&key, AAD_PASS, password.as_bytes(), k)?;
        let rec = wrap_key(&key, AAD_RECOVERY, &recovery[..], k)?;
        let header = json!({
            "format": FORMAT_NAME, "version": FORMAT_VERSION, "kdf": kdf_json(k),
            "pass": pass, "recovery": rec, "index": seal_index(&key, &[])?,
        });
        let bytes = serde_json::to_vec_pretty(&header).map_err(|e| e.to_string())?;
        write_atomic(&header_path(&vdir), &bytes)
            .map_err(|e| format!("Could not save the vault: {e}"))?;
        *guard(&self.open) = Some(Open {
            dir: vdir,
            key,
            files: Vec::new(),
            used: Instant::now(),
        });
        Ok(recovery_text(&recovery))
    }

    /// Opens the vault with its password.
    pub fn unlock(&self, data: &Path, password: Zeroizing<String>) -> Result<Value, String> {
        let vdir = dir(data);
        let header = read_header(&vdir)?.ok_or("There is no vault yet.")?;
        let key = unwrap_key(&header, "pass", AAD_PASS, password.as_bytes())?
            .ok_or("That password is not right.")?;
        self.finish_unlock(vdir, &header, key)
    }

    /// Opens the vault with its recovery key and sets a new password.
    pub fn recover(
        &self,
        data: &Path,
        code: Zeroizing<String>,
        new_password: Zeroizing<String>,
    ) -> Result<Value, String> {
        check_password(&new_password)?;
        let vdir = dir(data);
        let mut header = read_header(&vdir)?.ok_or("There is no vault yet.")?;
        let bytes = recovery_bytes(&code)
            .ok_or("That is not a recovery key: it has 32 letters and digits.")?;
        let key = unwrap_key(&header, "recovery", AAD_RECOVERY, &*bytes)?
            .ok_or("That recovery key is not right.")?;
        header["pass"] = wrap_key(&key, AAD_PASS, new_password.as_bytes(), kdf_now())?;
        let out = serde_json::to_vec_pretty(&header).map_err(|e| e.to_string())?;
        write_atomic(&header_path(&vdir), &out)
            .map_err(|e| format!("Could not save the vault: {e}"))?;
        self.finish_unlock(vdir, &header, key)
    }

    fn finish_unlock(&self, vdir: PathBuf, header: &Value, key: Key) -> Result<Value, String> {
        let files = open_index(&key, header)?;
        let o = Open {
            dir: vdir,
            key,
            files,
            used: Instant::now(),
        };
        o.clean_strays();
        let list = o.list();
        *guard(&self.open) = Some(o);
        Ok(list)
    }

    /// Changes the password; the files are not re-encrypted (the vault key stays the same).
    pub fn change_password(
        &self,
        data: &Path,
        old: Zeroizing<String>,
        new: Zeroizing<String>,
    ) -> Result<(), String> {
        check_password(&new)?;
        let vdir = dir(data);
        let mut header = read_header(&vdir)?.ok_or("There is no vault yet.")?;
        let key = unwrap_key(&header, "pass", AAD_PASS, old.as_bytes())?
            .ok_or("The current password is not right.")?;
        header["pass"] = wrap_key(&key, AAD_PASS, new.as_bytes(), kdf_now())?;
        let out = serde_json::to_vec_pretty(&header).map_err(|e| e.to_string())?;
        write_atomic(&header_path(&vdir), &out)
            .map_err(|e| format!("Could not save the vault: {e}"))?;
        if let Some(o) = guard(&self.open).as_mut() {
            o.used = Instant::now();
        }
        Ok(())
    }

    /// Wipes the key and deletes any copies opened in other programs.
    pub fn lock(&self) {
        guard(&self.open).take();
        clear_open_dir();
    }

    fn with_open<T>(&self, f: impl FnOnce(&mut Open) -> Result<T, String>) -> Result<T, String> {
        let mut g = guard(&self.open);
        let o = g.as_mut().ok_or("The vault is locked.")?;
        o.used = Instant::now();
        let out = f(o);
        // a long add or read counts as use until it ends
        if let Some(o) = g.as_mut() {
            o.used = Instant::now();
        }
        out
    }

    /// Encrypts files into the vault. The originals are left where they are.
    /// Returns `{ files, added: [names], failed: [{ name, error }] }`.
    pub fn add(&self, paths: &[PathBuf]) -> Result<Value, String> {
        let named: Vec<(PathBuf, String)> = paths
            .iter()
            .map(|p| {
                (
                    p.clone(),
                    p.file_name()
                        .map(|n| n.to_string_lossy().to_string())
                        .unwrap_or_default(),
                )
            })
            .collect();
        self.add_as(&named)
    }
    /// Like `add`, with the name each file gets in the vault (a Library item keeps its title).
    pub fn add_as(&self, items: &[(PathBuf, String)]) -> Result<Value, String> {
        self.with_open(|o| {
            let mut added = Vec::new();
            let mut failed = Vec::new();
            for (p, name) in items {
                let name = clean_name(name);
                match add_one(o, p, &name) {
                    Ok(()) => added.push(name),
                    Err(e) => failed.push(json!({ "name": name, "error": e })),
                }
            }
            Ok(json!({ "files": o.list(), "added": added, "failed": failed }))
        })
    }

    /// Decrypts a file into memory, for showing in the app (at most 300 MB).
    pub fn read(&self, id: &str) -> Result<Zeroizing<Vec<u8>>, String> {
        self.with_open(|o| {
            let e = o.entry(id)?;
            if e.size > VIEW_MAX {
                return Err(
                    "This file is too big to show here (over 300 MB). Use “Save a copy…”.".into(),
                );
            }
            let mut out = Zeroizing::new(Vec::with_capacity(e.size as usize));
            decrypt_to(o, e, &mut *out)?;
            Ok(out)
        })
    }

    /// Writes a decrypted copy to `dest` (via a temporary name, so a failure leaves nothing).
    pub fn export(&self, id: &str, dest: &Path) -> Result<(), String> {
        self.with_open(|o| {
            let e = o.entry(id)?;
            write_plain(o, e, dest)
        })
    }

    /// Decrypts a file into the private temporary folder and returns its path, for opening in
    /// its usual program. The copy is deleted when the vault locks, on exit and at the next start.
    pub fn open_copy(&self, id: &str) -> Result<PathBuf, String> {
        self.with_open(|o| {
            let e = o.entry(id)?;
            let sub = open_dir().join(new_id()?);
            make_private_dir(&sub)?;
            let dest = sub.join(&e.name);
            write_plain(o, e, &dest)?;
            Ok(dest)
        })
    }

    pub fn rename(&self, id: &str, name: &str) -> Result<Value, String> {
        self.with_open(|o| {
            let name = clean_name(name);
            let i = o
                .files
                .iter()
                .position(|e| e.id == id)
                .ok_or("That file is not in the vault.")?;
            let old = std::mem::replace(&mut o.files[i].name, name.clone());
            o.files[i].kind = kind_of(&name);
            if let Err(e) = o.save() {
                o.files[i].kind = kind_of(&old);
                o.files[i].name = old;
                return Err(e);
            }
            Ok(o.list())
        })
    }

    /// Deletes a file from the vault for good: its key leaves the list first, then the file goes.
    pub fn delete(&self, id: &str) -> Result<Value, String> {
        self.with_open(|o| {
            let i = o
                .files
                .iter()
                .position(|e| e.id == id)
                .ok_or("That file is not in the vault.")?;
            let e = o.files.remove(i);
            if let Err(err) = o.save() {
                o.files.insert(i, e);
                return Err(err);
            }
            let _ = fs::remove_file(file_path(&o.dir, &e.id));
            Ok(o.list())
        })
    }
}

/// Opens one sealed copy of the vault key (`pass` or `recovery`); None when the secret is wrong.
pub(crate) fn unwrap_key(
    header: &Value,
    which: &str,
    aad: &[u8],
    secret: &[u8],
) -> Result<Option<Key>, String> {
    let blob = header.get(which).ok_or("The vault file is damaged.")?;
    let salt = b64(blob, "salt")?;
    // each copy records its own settings; the vault-wide ones are the fallback
    let k = kdf_from(blob.get("kdf").unwrap_or(&header["kdf"]))?;
    let wkey = derive(secret, &salt, k)?;
    let Some(plain) = open_blob(&wkey, aad, blob)? else {
        return Ok(None);
    };
    if plain.len() != KEY_LEN {
        return Err("The vault file is damaged (key).".into());
    }
    let mut key: Key = Zeroizing::new([0u8; KEY_LEN]);
    key.copy_from_slice(&plain);
    Ok(Some(key))
}
/// Seals the vault key with a key made from `secret`; the copy records its own salt and settings.
pub(crate) fn wrap_key(
    key: &[u8; KEY_LEN],
    aad: &[u8],
    secret: &[u8],
    k: Kdf,
) -> Result<Value, String> {
    let salt: [u8; SALT_LEN] = random()?;
    let wkey = derive(secret, &salt, k)?;
    let mut v = seal_blob(&wkey, aad, key)?;
    v["salt"] = json!(B64.encode(salt));
    v["kdf"] = kdf_json(k);
    Ok(v)
}

fn add_one(o: &mut Open, src: &Path, name: &str) -> Result<(), String> {
    if o.files.len() >= MAX_FILES {
        return Err(format!("The vault holds at most {MAX_FILES} files."));
    }
    let meta = fs::metadata(src).map_err(|e| format!("Could not read it: {e}"))?;
    if !meta.is_file() {
        return Err("That is a folder, not a file.".into());
    }
    if meta.len() > MAX_FILE {
        return Err("It is bigger than 8 GB.".into());
    }
    let id = new_id()?;
    let key: Key = Zeroizing::new(random()?);
    let prefix: [u8; PREFIX_LEN] = random()?;
    let dest = file_path(&o.dir, &id);
    let part = o.dir.join(format!("{id}.hwv.part"));
    let size = match seal_file(src, &part, &dest, &key, &prefix, &id) {
        Ok(s) => s,
        Err(e) => {
            let _ = fs::remove_file(&part);
            return Err(e);
        }
    };
    let entry = Entry {
        id: id.clone(),
        name: name.to_string(),
        size,
        kind: kind_of(name),
        added: now_ms(),
        key,
    };
    // check it opens before the file counts as kept (the Library copy is only removed after this)
    let check = decrypt_to(o, &entry, &mut io::sink()).and_then(|n| {
        if n == size {
            Ok(())
        } else {
            Err("The check after locking failed.".into())
        }
    });
    o.files.push(entry);
    if let Err(e) = check.and_then(|()| o.save()) {
        o.files.pop();
        let _ = fs::remove_file(&dest);
        return Err(e);
    }
    Ok(())
}

/// Seals `src` into `part`, flushed to disk, then renames it to `dest`; returns the plain size.
fn seal_file(
    src: &Path,
    part: &Path,
    dest: &Path,
    key: &[u8; KEY_LEN],
    prefix: &[u8; PREFIX_LEN],
    id: &str,
) -> Result<u64, String> {
    let mut r = File::open(src).map_err(|e| format!("Could not open it: {e}"))?;
    let mut w = io::BufWriter::new(
        File::create(part).map_err(|e| format!("Could not write to the vault: {e}"))?,
    );
    w.write_all(FILE_MAGIC)
        .and_then(|_| w.write_all(prefix))
        .map_err(|e| e.to_string())?;
    let size = seal_stream(key, prefix, &file_head(id), &mut r, &mut w)?;
    w.into_inner()
        .map_err(|e| e.to_string())?
        .sync_all()
        .map_err(|e| e.to_string())?;
    fs::rename(part, dest).map_err(|e| e.to_string())?;
    Ok(size)
}

fn decrypt_to(o: &Open, e: &Entry, w: &mut impl Write) -> Result<u64, String> {
    let mut f = File::open(file_path(&o.dir, &e.id))
        .map_err(|_| "This file is missing from the vault folder.".to_string())?;
    let mut head = [0u8; 4 + PREFIX_LEN];
    if read_full(&mut f, &mut head).map_err(|e| e.to_string())? != head.len()
        || &head[..4] != FILE_MAGIC
    {
        return Err("This file is damaged or was changed, so it was not opened.".into());
    }
    let mut prefix = [0u8; PREFIX_LEN];
    prefix.copy_from_slice(&head[4..]);
    open_stream(
        &e.key,
        &prefix,
        &file_head(&e.id),
        &mut io::BufReader::new(f),
        w,
    )
}

/// Decrypts to `dest` through `dest.part`, removed again if anything fails.
fn write_plain(o: &Open, e: &Entry, dest: &Path) -> Result<(), String> {
    let part = dest.with_file_name(format!(
        "{}.part",
        dest.file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default()
    ));
    let done = File::create(&part)
        .map_err(|e| format!("Could not write the copy: {e}"))
        .and_then(|f| {
            let mut w = io::BufWriter::new(f);
            decrypt_to(o, e, &mut w)?;
            w.into_inner()
                .map_err(|e| e.to_string())?
                .sync_all()
                .map_err(|e| e.to_string())
        })
        .and_then(|()| {
            fs::rename(&part, dest).map_err(|e| format!("Could not write the copy: {e}"))
        });
    if done.is_err() {
        let _ = fs::remove_file(&part);
    }
    done
}

fn make_private_dir(p: &Path) -> Result<(), String> {
    fs::create_dir_all(p).map_err(|e| format!("Could not make a temporary folder: {e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        for d in [open_dir(), p.to_path_buf()] {
            let _ = fs::set_permissions(&d, fs::Permissions::from_mode(0o700));
        }
    }
    Ok(())
}

/// Deletes the copies opened in other programs. A copy a program still has open may stay
/// (Windows refuses to delete it); it goes at the next lock or start.
pub fn clear_open_dir() {
    let d = open_dir();
    if d.exists() {
        let _ = fs::remove_dir_all(&d);
    }
}

// ---------------------------------------------------------------- Lock a file (.hwlock)

const AAD_LOCK: &[u8] = b"helium-lock";
pub const LOCK_EXT: &str = "hwlock";

/// A path beside `want` that does not exist yet: "name (2).ext", "name (3).ext", …
fn free_path(want: PathBuf) -> PathBuf {
    if !want.exists() {
        return want;
    }
    let stem = want
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    let ext = want
        .extension()
        .map(|e| format!(".{}", e.to_string_lossy()))
        .unwrap_or_default();
    let parent = want.parent().map(Path::to_path_buf).unwrap_or_default();
    (2..10_000)
        .map(|n| parent.join(format!("{stem} ({n}){ext}")))
        .find(|p| !p.exists())
        .unwrap_or(want)
}

/// Writes `<file>.hwlock` beside `src`, sealed with a key made from `password`. Returns its path.
pub fn lock_file(src: &Path, password: Zeroizing<String>) -> Result<PathBuf, String> {
    check_password(&password)?;
    let meta = fs::metadata(src).map_err(|e| format!("Could not read it: {e}"))?;
    if !meta.is_file() {
        return Err("That is a folder, not a file.".into());
    }
    if meta.len() > MAX_FILE {
        return Err("It is bigger than 8 GB.".into());
    }
    let name = clean_name(
        &src.file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default(),
    );
    let dest = free_path(src.with_file_name(format!("{name}.{LOCK_EXT}")));
    let k = kdf_now();
    let salt: [u8; SALT_LEN] = random()?;
    let prefix: [u8; PREFIX_LEN] = random()?;
    let key = derive(password.as_bytes(), &salt, k)?;
    let header =
        json!({ "kdf": kdf_json(k), "salt": B64.encode(salt), "prefix": B64.encode(prefix) });
    let part = dest.with_extension(format!("{LOCK_EXT}.part"));
    if let Err(e) = write_locked(src, &part, &dest, &name, &header, &key, &prefix) {
        let _ = fs::remove_file(&part);
        return Err(e);
    }
    Ok(dest)
}

/// Writes the locked form of `src` into `part` (header, then the name and the file in pieces),
/// flushed to disk, then renames it to `dest`.
fn write_locked(
    src: &Path,
    part: &Path,
    dest: &Path,
    name: &str,
    header: &Value,
    key: &[u8; KEY_LEN],
    prefix: &[u8; PREFIX_LEN],
) -> Result<(), String> {
    let mut w = io::BufWriter::new(
        File::create(part).map_err(|e| format!("Could not write beside it: {e}"))?,
    );
    w.write_all(LOCK_MAGIC).map_err(|e| e.to_string())?;
    serde_json::to_writer(&mut w, header).map_err(|e| e.to_string())?;
    w.write_all(b"\n").map_err(|e| e.to_string())?;
    let name_len = u16::try_from(name.len()).map_err(|_| "The name is too long.".to_string())?;
    let mut first = name_len.to_be_bytes().to_vec();
    first.extend_from_slice(name.as_bytes());
    let mut r = io::Cursor::new(first)
        .chain(File::open(src).map_err(|e| format!("Could not open it: {e}"))?);
    seal_stream(key, prefix, AAD_LOCK, &mut r, &mut w)?;
    w.into_inner()
        .map_err(|e| e.to_string())?
        .sync_all()
        .map_err(|e| e.to_string())?;
    fs::rename(part, dest).map_err(|e| e.to_string())
}

/// Turns a `.hwlock` back into the file it holds, beside it under its own name. Returns the path.
pub fn unlock_file(src: &Path, password: Zeroizing<String>) -> Result<PathBuf, String> {
    const NOT_LOCKED: &str = "That is not a file locked by Helium Workspace.";
    let mut f = io::BufReader::new(File::open(src).map_err(|e| format!("Could not open it: {e}"))?);
    let mut magic = [0u8; 8];
    if read_full(&mut f, &mut magic).map_err(|e| e.to_string())? != magic.len()
        || magic != LOCK_MAGIC
    {
        return Err(NOT_LOCKED.into());
    }
    let mut line = Vec::new();
    let mut one = [0u8; 1];
    loop {
        if read_full(&mut f, &mut one).map_err(|e| e.to_string())? == 0
            || line.len() > LOCK_HEADER_MAX
        {
            return Err(NOT_LOCKED.into());
        }
        if one[0] == b'\n' {
            break;
        }
        line.push(one[0]);
    }
    let header: Value = serde_json::from_slice(&line).map_err(|_| NOT_LOCKED.to_string())?;
    let k = kdf_from(header.get("kdf").ok_or(NOT_LOCKED)?)?;
    let salt = b64(&header, "salt")?;
    let prefix: [u8; PREFIX_LEN] = b64(&header, "prefix")?
        .try_into()
        .map_err(|_| NOT_LOCKED.to_string())?;
    let key = derive(password.as_bytes(), &salt, k)?;
    // the first piece decides whether the password is right; nothing is written before it opens
    let parent = src.parent().map(Path::to_path_buf).unwrap_or_default();
    let mut out = NameThenFile {
        name: Vec::new(),
        want: None,
        dir: parent,
        part: None,
        file: None,
        dest: None,
    };
    let done = open_stream(&key, &prefix, AAD_LOCK, &mut f, &mut out).and_then(|_| out.finish());
    match done {
        Ok(p) => Ok(p),
        Err(e) => {
            out.abort();
            if e.starts_with("This file is damaged") && out.dest.is_none() {
                Err("That password is not right, or the file was changed.".into())
            } else {
                Err(e)
            }
        }
    }
}

/// The writer for `unlock_file`: reads the name off the front, then writes the rest to
/// `<name>.part` beside the locked file, renamed when everything checked out.
struct NameThenFile {
    name: Vec<u8>,
    want: Option<usize>,
    dir: PathBuf,
    part: Option<PathBuf>,
    file: Option<io::BufWriter<File>>,
    dest: Option<PathBuf>,
}
impl Write for NameThenFile {
    fn write(&mut self, mut buf: &[u8]) -> io::Result<usize> {
        let all = buf.len();
        while self.file.is_none() && !buf.is_empty() {
            let need = match self.want {
                None => 2,
                Some(n) => 2 + n,
            };
            let take = (need - self.name.len()).min(buf.len());
            self.name.extend_from_slice(&buf[..take]);
            buf = &buf[take..];
            if self.want.is_none() && self.name.len() == 2 {
                self.want = Some(usize::from(u16::from_be_bytes([
                    self.name[0],
                    self.name[1],
                ])));
            }
            if let Some(n) = self.want {
                if self.name.len() == 2 + n {
                    let name = clean_name(&String::from_utf8_lossy(&self.name[2..]));
                    let dest = free_path(self.dir.join(&name));
                    let part = dest.with_file_name(format!("{name}.part"));
                    self.file = Some(io::BufWriter::new(File::create(&part)?));
                    self.part = Some(part);
                    self.dest = Some(dest);
                }
            }
        }
        if let Some(f) = self.file.as_mut() {
            f.write_all(buf)?;
        }
        Ok(all)
    }
    fn flush(&mut self) -> io::Result<()> {
        self.file.as_mut().map_or(Ok(()), Write::flush)
    }
}
impl NameThenFile {
    fn finish(&mut self) -> Result<PathBuf, String> {
        let (Some(w), Some(part), Some(dest)) =
            (self.file.take(), self.part.take(), self.dest.clone())
        else {
            return Err("That is not a file locked by Helium Workspace.".into());
        };
        w.into_inner()
            .map_err(|e| e.to_string())?
            .sync_all()
            .map_err(|e| e.to_string())?;
        fs::rename(&part, &dest).map_err(|e| format!("Could not write the file: {e}"))?;
        Ok(dest)
    }
    fn abort(&mut self) {
        self.file.take();
        if let Some(p) = self.part.take() {
            let _ = fs::remove_file(p);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Tmp(PathBuf);
    impl Drop for Tmp {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    fn tmp(tag: &str) -> Tmp {
        let d = std::env::temp_dir().join(format!("hw-vault-{tag}-{}", new_id().expect("id")));
        fs::create_dir_all(&d).expect("dir");
        Tmp(d)
    }
    fn pw(s: &str) -> Zeroizing<String> {
        Zeroizing::new(s.to_string())
    }
    fn roundtrip(len: usize) {
        let key: [u8; KEY_LEN] = random().expect("rand");
        let prefix: [u8; PREFIX_LEN] = random().expect("rand");
        let plain: Vec<u8> = (0..len).map(|i| (i * 31 % 251) as u8).collect();
        let mut sealed = Vec::new();
        assert_eq!(
            seal_stream(&key, &prefix, b"h", &mut plain.as_slice(), &mut sealed).expect("seal"),
            len as u64
        );
        let mut back = Vec::new();
        open_stream(&key, &prefix, b"h", &mut sealed.as_slice(), &mut back).expect("open");
        assert_eq!(back, plain, "length {len}");
    }

    #[test]
    fn pieces_round_trip_at_the_edges() {
        for len in [0, 1, PIECE - 1, PIECE, PIECE + 1, 2 * PIECE] {
            roundtrip(len);
        }
    }

    #[test]
    fn tampering_is_caught() {
        let key: [u8; KEY_LEN] = random().expect("rand");
        let prefix: [u8; PREFIX_LEN] = random().expect("rand");
        let plain = vec![7u8; PIECE + 100];
        let mut sealed = Vec::new();
        seal_stream(&key, &prefix, b"h", &mut plain.as_slice(), &mut sealed).expect("seal");
        let open =
            |s: &[u8], head: &[u8]| open_stream(&key, &prefix, head, &mut &s[..], &mut Vec::new());
        assert!(open(&sealed, b"h").is_ok());
        let mut flipped = sealed.clone();
        flipped[10] ^= 1;
        assert!(open(&flipped, b"h").is_err(), "a changed byte");
        assert!(
            open(&sealed[..PIECE + TAG], b"h").is_err(),
            "the last piece dropped"
        );
        assert!(
            open(&sealed[..sealed.len() - 1], b"h").is_err(),
            "cut short"
        );
        assert!(
            open(&sealed, b"other file").is_err(),
            "moved to another file"
        );
        let mut longer = sealed.clone();
        longer.push(0);
        assert!(open(&longer, b"h").is_err(), "bytes after the end");
    }

    #[test]
    fn recovery_key_text_round_trips_and_forgives_typing() {
        let b: [u8; RECOVERY_BYTES] = random().expect("rand");
        let t = recovery_text(&b);
        assert_eq!(t.len(), 32 + 7, "{}", t.as_str());
        assert_eq!(*recovery_bytes(&t).expect("back"), b);
        let typed = t
            .to_lowercase()
            .replace('-', " ")
            .replace('0', "o")
            .replace('1', "l");
        assert_eq!(*recovery_bytes(&typed).expect("typed"), b);
        assert!(recovery_bytes("ABCD").is_none());
        assert!(recovery_bytes(&format!("{}U", t.as_str())).is_none());
    }

    #[test]
    fn vault_create_add_read_rename_delete_lock_unlock() {
        let t = tmp("v");
        let v = Vault::default();
        assert!(v.create(&t.0, pw("short")).is_err(), "too short");
        let rec = v.create(&t.0, pw("correct horse")).expect("create");
        assert!(
            v.create(&t.0, pw("correct horse")).is_err(),
            "only one vault"
        );
        let src = t.0.join("paper.pdf");
        let body: Vec<u8> = (0..PIECE + 5).map(|i| (i % 256) as u8).collect();
        fs::write(&src, &body).expect("write");
        let r = v.add(&[src.clone(), t.0.join("missing.txt")]).expect("add");
        assert_eq!(r["added"], json!(["paper.pdf"]));
        assert_eq!(r["failed"].as_array().map(Vec::len), Some(1));
        assert!(src.exists(), "the original is left alone");
        let id = r["files"][0]["id"].as_str().expect("id").to_string();
        assert_eq!(r["files"][0]["kind"], "pdf");
        assert_eq!(*v.read(&id).expect("read"), body);
        // nothing readable on disk
        let sealed = fs::read(file_path(&dir(&t.0), &id)).expect("sealed");
        assert!(!sealed.windows(64).any(|w| w == &body[1000..1064]));
        let header = fs::read_to_string(header_path(&dir(&t.0))).expect("header");
        assert!(
            !header.contains("paper"),
            "names are inside the sealed list"
        );
        v.rename(&id, "notes/../x:y.txt").expect("rename");
        let st = v.status(&t.0).expect("status");
        assert_eq!(st["files"][0]["name"], "notes_.._x_y.txt");
        assert_eq!(st["files"][0]["kind"], "text");
        let out = t.0.join("copy.bin");
        v.export(&id, &out).expect("export");
        assert_eq!(fs::read(&out).expect("copy"), body);
        v.lock();
        assert!(v.read(&id).is_err(), "locked");
        assert_eq!(v.status(&t.0).expect("status")["open"], false);
        assert_eq!(
            v.unlock(&t.0, pw("wrong password")).unwrap_err(),
            "That password is not right."
        );
        let list = v.unlock(&t.0, pw("correct horse")).expect("unlock");
        assert_eq!(list.as_array().map(Vec::len), Some(1));
        // change the password, then the recovery key still works and sets a new one
        assert!(v
            .change_password(&t.0, pw("not it at all"), pw("new secret 1"))
            .is_err());
        v.change_password(&t.0, pw("correct horse"), pw("new secret 1"))
            .expect("change");
        v.lock();
        assert!(v.unlock(&t.0, pw("correct horse")).is_err());
        v.unlock(&t.0, pw("new secret 1")).expect("new password");
        v.lock();
        assert!(v
            .recover(
                &t.0,
                pw("AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA"),
                pw("another one")
            )
            .is_err());
        v.recover(&t.0, rec.clone(), pw("another one"))
            .expect("recover");
        v.lock();
        v.unlock(&t.0, pw("another one")).expect("after recovery");
        assert_eq!(*v.read(&id).expect("read again"), body);
        v.delete(&id).expect("delete");
        assert!(!file_path(&dir(&t.0), &id).exists());
        assert_eq!(v.status(&t.0).expect("status")["files"], json!([]));
    }

    #[test]
    fn strays_are_cleaned_and_a_changed_list_is_refused() {
        let t = tmp("s");
        let v = Vault::default();
        v.create(&t.0, pw("correct horse")).expect("create");
        let vd = dir(&t.0);
        fs::write(vd.join("abcd.hwv.part"), b"half").expect("part");
        fs::write(vd.join("abcd.hwv"), b"orphan").expect("orphan");
        v.lock();
        v.unlock(&t.0, pw("correct horse")).expect("unlock");
        assert!(!vd.join("abcd.hwv.part").exists() && !vd.join("abcd.hwv").exists());
        v.lock();
        let mut h: Value =
            serde_json::from_slice(&fs::read(header_path(&vd)).expect("read")).expect("json");
        let s = h["index"]["sealed"].as_str().expect("s").to_string();
        let mut raw = B64.decode(s).expect("b64");
        raw[0] ^= 1;
        h["index"]["sealed"] = json!(B64.encode(raw));
        fs::write(header_path(&vd), serde_json::to_vec(&h).expect("json")).expect("write");
        assert!(v
            .unlock(&t.0, pw("correct horse"))
            .unwrap_err()
            .contains("damaged or was changed"));
        h["version"] = json!(FORMAT_VERSION + 1);
        fs::write(header_path(&vd), serde_json::to_vec(&h).expect("json")).expect("write");
        assert!(v.status(&t.0).unwrap_err().contains("newer version"));
    }

    #[test]
    fn locked_file_round_trip_wrong_password_and_name_hidden() {
        let t = tmp("l");
        let src = t.0.join("Lab results.pdf");
        let body = b"%PDF-1.4 secret".repeat(1000);
        fs::write(&src, &body).expect("write");
        let locked = lock_file(&src, pw("lock it up")).expect("lock");
        assert_eq!(
            locked.file_name().and_then(|n| n.to_str()),
            Some("Lab results.pdf.hwlock")
        );
        let sealed = fs::read(&locked).expect("read");
        assert!(sealed.starts_with(LOCK_MAGIC));
        assert!(!sealed.windows(6).any(|w| w == b"secret"));
        let before = fs::read_dir(&t.0).expect("dir").count();
        assert_eq!(
            unlock_file(&locked, pw("not the one")).unwrap_err(),
            "That password is not right, or the file was changed."
        );
        assert_eq!(
            fs::read_dir(&t.0).expect("dir").count(),
            before,
            "nothing left behind"
        );
        let back = unlock_file(&locked, pw("lock it up")).expect("unlock");
        assert_eq!(
            back.file_name().and_then(|n| n.to_str()),
            Some("Lab results (2).pdf"),
            "the original is not overwritten"
        );
        assert_eq!(fs::read(&back).expect("back"), body);
        fs::write(t.0.join("plain.txt"), b"hello").expect("w");
        assert_eq!(
            unlock_file(&t.0.join("plain.txt"), pw("whatever!")).unwrap_err(),
            "That is not a file locked by Helium Workspace."
        );
        // a crafted header asking for huge memory is refused before any work
        let mut evil = LOCK_MAGIC.to_vec();
        evil.extend_from_slice(br#"{"kdf":{"alg":"argon2id","m":4000000000,"t":1,"p":1},"salt":"AAAAAAAAAAAAAAAAAAAAAA==","prefix":"AAAAAAAAAAA="}"#);
        evil.push(b'\n');
        fs::write(t.0.join("evil.hwlock"), evil).expect("w");
        assert!(unlock_file(&t.0.join("evil.hwlock"), pw("whatever!"))
            .unwrap_err()
            .contains("more memory"));
    }

    #[test]
    fn copies_opened_outside_go_when_the_vault_locks() {
        let t = tmp("o");
        let v = Vault::default();
        v.create(&t.0, pw("correct horse")).expect("create");
        let src = t.0.join("sheet.xlsx");
        fs::write(&src, b"cells").expect("write");
        let id = v.add(&[src]).expect("add")["files"][0]["id"]
            .as_str()
            .expect("id")
            .to_string();
        let copy = v.open_copy(&id).expect("open");
        assert_eq!(
            copy.file_name().and_then(|n| n.to_str()),
            Some("sheet.xlsx"),
            "keeps its name for the other program"
        );
        assert!(copy.starts_with(open_dir()));
        assert_eq!(fs::read(&copy).expect("read"), b"cells");
        v.lock();
        assert!(!copy.exists(), "deleted on lock");
    }

    #[test]
    fn real_settings_take_a_bounded_time() {
        // the shipped settings, once: they must finish and give 32 bytes
        let k = derive(b"password", &[1u8; SALT_LEN], KDF).expect("derive");
        assert_eq!(k.len(), KEY_LEN);
    }
}
