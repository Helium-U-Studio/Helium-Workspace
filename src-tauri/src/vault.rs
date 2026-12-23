//! The vault (Library › Vault) and locked files: files encrypted on this computer with a key made
//! from a password. Format, threads and decisions: docs/VAULT.md, decisions 011 and 053.
//! The files themselves and the folder they are in: vaultdir.rs. Storage before 3.4: vaultold.rs.
//!
//! Only this module ever holds a key or a password. The page gets names, sizes and, for viewing,
//! decrypted bytes. Keys are wiped (`zeroize`) when the vault locks and whenever they are dropped.

use crate::vaultdir::{self, Front, Label, Origin, Roots};
use crate::vaultold;
use aws_lc_rs::aead::{Aad, LessSafeKey, Nonce, UnboundKey, AES_256_GCM};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::fs::{self, File};
use std::io::{self, BufRead, Read, Write};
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
const FORMAT_VERSION: u64 = 2;
const FORMAT_NAME: &str = "helium-vault";
const LOCK_MAGIC: &[u8] = b"HWLOCK1\n";
/// the end of a locked file's one-line header must come within this many bytes
const LOCK_HEADER_MAX: usize = 1024;
/// biggest file the vault or Lock a file takes
pub const MAX_FILE: u64 = 8 << 30;
/// biggest file shown in the app from memory
pub const VIEW_MAX: u64 = 300 << 20;
const MAX_FILES: usize = 10_000;
const NAME_MAX: usize = 255;
/// the name of a file that has none
pub(crate) const NAME_FALLBACK: &str = "file";
pub const MIN_PASSWORD: usize = 8;
const MAX_PASSWORD: usize = 1024;
/// how often the watcher looks at whether the vault should lock itself
const WATCH_EVERY: Duration = Duration::from_secs(30);
/// default auto-lock time
pub const IDLE_DEFAULT: Duration = Duration::from_secs(10 * 60);
const IDLE_MAX_MIN: u64 = 240;
/// the folder (in the system's temporary folder) for copies opened in other programs
const OPEN_DIR: &str = "helium-vault-open";
/// the ending of a document written in the vault
const DOC_EXT: &str = "hdoc";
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

/// One file in the open vault. Its key (in `front`) is wiped when the entry is dropped.
struct Entry {
    /// what the page calls it by
    handle: String,
    path: PathBuf,
    name: String,
    kind: &'static str,
    front: Front,
    seen: Seen,
}

/// The unlocked vault: its key and its list.
struct Open {
    folder: PathBuf,
    /// names in the folder are letters and digits
    hide: bool,
    key: Key,
    files: Vec<Entry>,
    /// files of this vault that were opened from somewhere else
    guests: Vec<Entry>,
    /// files in the folder that cannot be opened, and why
    bad: Vec<(String, String)>,
    used: Instant,
}

/// A decrypted copy another program was given. It holds no key, so it outlives a lock while that
/// program still has the file open.
struct Outside {
    handle: String,
    name: String,
    copy: PathBuf,
    /// what it held when it was last the same as the vault's
    sum: Vec<u8>,
    seen: Seen,
}

/// The vault's state, kept in the app's state. The `open` lock is held for the whole of each call,
/// so writes never interleave. Lock order: `outside`, then `open`, then the small ones; none of
/// them is taken while another app lock is held.
pub struct Vault {
    open: Mutex<Option<Open>>,
    outside: Mutex<Vec<Outside>>,
    idle: Mutex<Duration>,
    /// closing this channel stops the watcher thread
    stop: Mutex<Option<Sender<()>>>,
    /// where a new vault's folder goes
    place: Mutex<PathBuf>,
    /// files the user last picked for Lock a file / Unlock a file; the page refers to them by
    /// number, so it can never name a path itself
    picked: Mutex<Vec<PathBuf>>,
    /// files encrypted last whose originals may be deleted, by number too
    originals: Mutex<Vec<(PathBuf, Seen)>>,
    /// files double-clicked in Explorer that the page has not asked about yet
    arrived: Mutex<Vec<PathBuf>>,
    /// those that wait for the vault to be unlocked
    visits: Mutex<Vec<PathBuf>>,
}

impl Default for Vault {
    fn default() -> Self {
        Vault {
            open: Mutex::new(None),
            outside: Mutex::new(Vec::new()),
            idle: Mutex::new(IDLE_DEFAULT),
            stop: Mutex::new(None),
            place: Mutex::new(PathBuf::from(vaultdir::FOLDER_NAME)),
            picked: Mutex::new(Vec::new()),
            originals: Mutex::new(Vec::new()),
            arrived: Mutex::new(Vec::new()),
            visits: Mutex::new(Vec::new()),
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

/// Where Helium keeps the vault's header, inside its data folder. The files are in the folder the
/// user chose (vaultdir.rs).
pub fn dir(data: &Path) -> PathBuf {
    data.join("vault")
}
/// The folder the vault's files are in, for a full export; `None` with no vault or an older one
pub fn files_folder(data: &Path) -> Option<PathBuf> {
    let h = read_header(&header_path(&dir(data))).ok()??;
    (version_of(&h) > 1)
        .then(|| folder_of(&h))
        .filter(|p| p.is_dir())
}
pub(crate) fn header_path(vdir: &Path) -> PathBuf {
    vdir.join("vault.json")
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
pub(crate) fn b64(v: &Value, name: &str) -> Result<Vec<u8>, String> {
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

/// Seals `plain` with a fresh random nonce, as bytes: the nonce, then the sealed data and its tag
pub(crate) fn seal_bytes(key: &[u8; KEY_LEN], aad: &[u8], plain: &[u8]) -> Result<Vec<u8>, String> {
    let nonce: [u8; NONCE_LEN] = random()?;
    let mut buf = Vec::with_capacity(NONCE_LEN + plain.len() + TAG);
    buf.extend_from_slice(&nonce);
    buf.extend_from_slice(plain);
    let tag = aead(key)?
        .seal_in_place_separate_tag(
            Nonce::assume_unique_for_key(nonce),
            Aad::from(aad),
            &mut buf[NONCE_LEN..],
        )
        .map_err(|_| "Could not encrypt.".to_string())?;
    buf.extend_from_slice(tag.as_ref());
    Ok(buf)
}
/// Opens what `seal_bytes` made, in place; `None` when the key is wrong or anything was changed
pub(crate) fn open_bytes(
    key: &[u8; KEY_LEN],
    aad: &[u8],
    sealed: &mut [u8],
) -> Option<Zeroizing<Vec<u8>>> {
    let (nonce, data) = sealed.split_at_mut_checked(NONCE_LEN)?;
    let nonce = Nonce::try_assume_unique_for_key(nonce).ok()?;
    let plain = aead(key)
        .ok()?
        .open_in_place(nonce, Aad::from(aad), data)
        .ok()?;
    Some(Zeroizing::new(plain.to_vec()))
}
/// A file's key as text for its sealed front part, and back
pub(crate) fn key_text(key: &Key) -> String {
    B64.encode(&key[..])
}
pub(crate) fn key_of(text: &str) -> Option<Key> {
    let raw = Zeroizing::new(B64.decode(text).ok()?);
    if raw.len() != KEY_LEN {
        return None;
    }
    let mut key: Key = Zeroizing::new([0u8; KEY_LEN]);
    key.copy_from_slice(&raw);
    Some(key)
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
pub(crate) fn read_full(r: &mut impl Read, buf: &mut [u8]) -> io::Result<usize> {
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
pub(crate) fn open_stream(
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
        "txt" | "md" | "csv" | "json" | "log" | "tsv" | "ini" | "cfg" | "conf" | "yaml" | "yml"
        | "toml" | "xml" | "html" | "htm" | "css" | "js" | "ts" | "py" | "rs" | "lua" | "luau"
        | "c" | "h" | "cpp" | "cs" | "java" | "sql" | "sh" | "bat" | "ps1" | "srt" => "text",
        // a document written in the vault: a web page Helium made (docs/VAULT.md)
        DOC_EXT => "doc",
        _ => "other",
    }
}

/// A name that is safe as a file name on Windows and macOS (no folders, no reserved characters).
pub(crate) fn clean_name(name: &str) -> String {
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
        s = NAME_FALLBACK.into();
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

// ---------------------------------------------------------------- the vault's header

const AAD_PASS: &[u8] = b"helium-vault v1 password";
const AAD_RECOVERY: &[u8] = b"helium-vault v1 recovery";

pub(crate) fn read_header(path: &Path) -> Result<Option<Value>, String> {
    let bytes = match fs::read(path) {
        Ok(b) => b,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(format!("Could not read the vault: {e}")),
    };
    let v: Value =
        serde_json::from_slice(&bytes).map_err(|_| "The vault file is damaged.".to_string())?;
    if v.get("format").and_then(Value::as_str) != Some(FORMAT_NAME) {
        return Err("The vault file is damaged (format).".into());
    }
    if version_of(&v) > FORMAT_VERSION {
        return Err("This vault was made by a newer version of Helium Workspace. Update the app to open it.".into());
    }
    Ok(Some(v))
}
fn version_of(header: &Value) -> u64 {
    header.get("version").and_then(Value::as_u64).unwrap_or(0)
}
fn save_header(vdir: &Path, header: &Value) -> Result<(), String> {
    fs::create_dir_all(vdir).map_err(|e| format!("Could not save the vault: {e}"))?;
    let bytes = serde_json::to_vec_pretty(header).map_err(|e| e.to_string())?;
    write_atomic(&header_path(vdir), &bytes).map_err(|e| format!("Could not save the vault: {e}"))
}
fn folder_of(header: &Value) -> PathBuf {
    PathBuf::from(header.get("folder").and_then(Value::as_str).unwrap_or(""))
}
/// Whether the header kept in `folder` is this vault's; `None` when there is none there.
pub(crate) fn holds(folder: &Path, id: &str) -> Option<bool> {
    match read_header(&folder.join(vaultdir::HEADER_COPY)) {
        Ok(None) => None,
        Ok(Some(h)) => Some(h.get("id").and_then(Value::as_str) == Some(id)),
        // unreadable or from a newer version: somebody's vault, and not one to write over
        Err(_) => Some(false),
    }
}
/// Keeps the folder's copy of the header the same as Helium's own, without the parts that only
/// mean something on this computer. A missing folder is not made here.
fn save_copy(folder: &Path, header: &Value) -> Result<(), String> {
    let mut h = header.clone();
    if let Some(o) = h.as_object_mut() {
        o.remove("folder");
        o.remove("hide");
    }
    let bytes = serde_json::to_vec_pretty(&h).map_err(|e| e.to_string())?;
    let path = folder.join(vaultdir::HEADER_COPY);
    if fs::read(&path).is_ok_and(|was| was == bytes) {
        return Ok(());
    }
    write_atomic(&path, &bytes).map_err(|e| format!("Could not write to the vault folder: {e}"))
}

// ---------------------------------------------------------------- the open vault's list

/// How a file looked when it was read: its length and when it was last written
pub(crate) type Seen = Option<(u64, SystemTime)>;
pub(crate) fn seen(p: &Path) -> Seen {
    let m = fs::metadata(p).ok()?;
    Some((m.len(), m.modified().ok()?))
}
fn ms(t: SystemTime) -> u64 {
    t.duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}
fn name_of(p: &Path) -> String {
    p.file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default()
}

impl Entry {
    fn new(handle: String, path: PathBuf, front: Front) -> Entry {
        let name = vaultdir::shown_name(&path, &front.name);
        Entry {
            handle,
            kind: kind_of(&name),
            name,
            seen: seen(&path),
            path,
            front,
        }
    }
    fn json(&self, folder: &Path) -> Value {
        let inside = self
            .path
            .parent()
            .and_then(|p| p.strip_prefix(folder).ok())
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();
        json!({
            "id": self.handle, "name": self.name, "size": self.front.size, "kind": self.kind,
            "added": self.front.added, "modified": self.seen.map_or(0, |(_, t)| ms(t)),
            "in": inside,
        })
    }
    fn label(&self) -> Label<'_> {
        Label {
            id: self.front.id,
            name: &self.front.name,
            added: self.front.added,
        }
    }
}

impl Open {
    /// Brings the list up to date with the folder. Only files that are new or were written since
    /// are read, and only their front part. A file keeps its handle while it keeps its place, so
    /// what the page is showing stays the file it was.
    fn scan(&mut self) {
        let mut old: HashMap<PathBuf, Entry> =
            self.files.drain(..).map(|e| (e.path.clone(), e)).collect();
        let mut taken: HashSet<String> = HashSet::new();
        let mut fresh = Vec::new();
        for p in vaultdir::files_in(&self.folder) {
            match old.remove(&p) {
                Some(e) if e.seen.is_some() && e.seen == seen(&p) => {
                    taken.insert(e.handle.clone());
                    self.files.push(e);
                }
                was => fresh.push((p, was.map(|e| (e.handle, e.front.id)))),
            }
        }
        // those that were here before get their handles first
        fresh.sort_by_key(|(_, was)| was.is_none());
        self.bad.clear();
        for (p, was) in fresh {
            match vaultdir::read_front(&p, &self.key) {
                Ok(front) => {
                    let handle = was
                        .filter(|(h, id)| *id == front.id && !taken.contains(h))
                        .map(|(h, _)| h)
                        .unwrap_or_else(|| vaultdir::free_handle(&front.id, &taken));
                    taken.insert(handle.clone());
                    self.files.push(Entry::new(handle, p, front));
                }
                Err(b) => self.bad.push((name_of(&p), b.text())),
            }
        }
        self.guests.retain(|g| g.path.exists());
    }
    /// A file of the list, or one opened from somewhere else. A file that is no longer where it
    /// was is looked for once more: it may only have been renamed in Explorer.
    fn find(&mut self, handle: &str) -> Result<&mut Entry, String> {
        let there = |o: &Open| {
            o.files
                .iter()
                .chain(&o.guests)
                .any(|e| e.handle == handle && e.path.exists())
        };
        if !there(self) {
            self.scan();
        }
        self.files
            .iter_mut()
            .chain(self.guests.iter_mut())
            .find(|e| e.handle == handle)
            .ok_or_else(|| "That file is no longer in the vault folder.".to_string())
    }
    fn list(&mut self) -> Value {
        self.scan();
        self.files
            .sort_by(|a, b| b.front.added.cmp(&a.front.added).then(a.name.cmp(&b.name)));
        self.files.iter().map(|e| e.json(&self.folder)).collect()
    }
    /// Seals everything `r` gives into a new file of the folder; returns its handle.
    fn put(&mut self, name: &str, r: &mut impl Read) -> Result<String, String> {
        if self.files.len() >= MAX_FILES {
            return Err(format!("The vault holds at most {MAX_FILES} files."));
        }
        if !self.folder.is_dir() {
            return Err(NO_FOLDER.into());
        }
        let label = Label {
            id: random()?,
            name,
            added: now_ms(),
        };
        let path = vaultdir::free_path(&self.folder, name, &label.id, self.hide, None);
        let front = vaultdir::write_file(&path, &self.key, &label, r)?;
        let handle = vaultdir::hex(&label.id);
        self.files.push(Entry::new(handle.clone(), path, front));
        Ok(handle)
    }
    fn add_file(&mut self, src: &Path, name: &str) -> Result<(), String> {
        let meta = fs::metadata(src).map_err(|e| format!("Could not read it: {e}"))?;
        if !meta.is_file() {
            return Err("That is a folder, not a file.".into());
        }
        if meta.len() > MAX_FILE {
            return Err("It is bigger than 8 GB.".into());
        }
        let mut f = File::open(src).map_err(|e| format!("Could not open it: {e}"))?;
        self.put(name, &mut f).map(|_| ())
    }
}

const NO_FOLDER: &str = "The vault folder is not there. If it is on a drive that is not connected, connect it; or choose where the folder is now.";

// ---------------------------------------------------------------- the vault's calls

impl Vault {
    /// Starts the thread that locks the vault when it has not been used for the auto-lock time,
    /// and that keeps changes made in other programs. `on_lock` tells the page, with the names of
    /// files whose changes could not be kept. The thread stops when `shutdown` closes its channel.
    pub fn start_watcher(self: &Arc<Self>, on_lock: impl Fn(Vec<String>) + Send + 'static) {
        let (tx, rx) = mpsc::channel::<()>();
        *guard(&self.stop) = Some(tx);
        let me = Arc::clone(self);
        let spawned = std::thread::Builder::new()
            .name("vault-watch".into())
            .spawn(move || {
                // wakes on each tick; a closed channel (the app is exiting) ends the thread
                while let Ok(()) | Err(RecvTimeoutError::Timeout) = rx.recv_timeout(watch_every()) {
                    me.keep_changes();
                    let idle = *guard(&me.idle);
                    if idle.is_zero() {
                        continue;
                    }
                    let due = guard(&me.open)
                        .as_ref()
                        .is_some_and(|o| o.used.elapsed() >= idle);
                    if due {
                        on_lock(me.lock());
                    }
                }
            });
        if let Err(e) = spawned {
            eprintln!("vault: the auto-lock watcher could not start: {e}");
        }
    }
    /// On exit: keeps changes, wipes the key, deletes opened copies and stops the watcher.
    pub fn shutdown(&self) {
        self.lock();
        guard(&self.stop).take();
    }

    /// Keeps the files just picked; returns their names, in order.
    pub fn set_picked(&self, paths: Vec<PathBuf>) -> Vec<String> {
        let names = paths.iter().map(|p| name_of(p)).collect();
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

    /// Where a new vault's folder goes (or an older vault moves to): the default at start, then
    /// what the user chose.
    pub fn set_place(&self, folder: PathBuf) {
        *guard(&self.place) = folder;
    }

    /// `{ exists, open, old, adopt, folder, found, hide, kept, idleMin, files?, bad? }`:
    /// `old` before the move to the visible folder, `adopt` when the chosen folder holds a vault
    /// this computer does not know, `found` when the folder is there, `kept` while the files from
    /// before 3.4 are.
    pub fn status(&self, data: &Path) -> Result<Value, String> {
        let vdir = dir(data);
        let header = read_header(&header_path(&vdir))?;
        let place = guard(&self.place).clone();
        let old = header.as_ref().is_some_and(|h| version_of(h) == 1);
        let folder = match &header {
            Some(h) if !old => folder_of(h),
            _ => place,
        };
        let mut v = json!({
            "exists": header.is_some(), "open": false, "old": old,
            "adopt": header.is_none() && folder.join(vaultdir::HEADER_COPY).exists(),
            "folder": folder.to_string_lossy(), "found": folder.is_dir(),
            "hide": header.as_ref().is_some_and(|h| h["hide"] == true),
            "kept": vaultold::kept(&vdir).is_dir(),
            "idleMin": guard(&self.idle).as_secs() / idle_unit(),
        });
        if let Some(o) = guard(&self.open).as_mut() {
            v["exists"] = json!(true);
            v["open"] = json!(true);
            v["files"] = o.list();
            v["bad"] = o
                .bad
                .iter()
                .map(|(n, e)| json!({ "name": n, "error": e }))
                .collect();
        }
        Ok(v)
    }

    /// Makes a new vault in the chosen folder and opens it; returns the recovery key, shown once.
    pub fn create(
        &self,
        data: &Path,
        password: Zeroizing<String>,
    ) -> Result<Zeroizing<String>, String> {
        check_password(&password)?;
        let vdir = dir(data);
        let folder = guard(&self.place).clone();
        if read_header(&header_path(&vdir))?.is_some()
            || folder.join(vaultdir::HEADER_COPY).exists()
        {
            return Err("There is already a vault here.".into());
        }
        fs::create_dir_all(&folder).map_err(|e| format!("Could not make the vault folder: {e}"))?;
        let key: Key = Zeroizing::new(random()?);
        let recovery: Zeroizing<[u8; RECOVERY_BYTES]> = Zeroizing::new(random()?);
        let k = kdf_now();
        let header = json!({
            "format": FORMAT_NAME, "version": FORMAT_VERSION, "kdf": kdf_json(k),
            "id": vaultdir::hex(&vaultdir::vault_id(&key)),
            "pass": wrap_key(&key, AAD_PASS, password.as_bytes(), k)?,
            "recovery": wrap_key(&key, AAD_RECOVERY, &recovery[..], k)?,
            "folder": folder.to_string_lossy(), "hide": false,
        });
        save_copy(&folder, &header)?;
        save_header(&vdir, &header)?;
        *guard(&self.open) = Some(Open::new(folder, false, key));
        Ok(recovery_text(&recovery))
    }

    /// This computer's vault, or the one in the chosen folder when there is none here yet.
    fn header(&self, data: &Path) -> Result<Value, String> {
        if let Some(h) = read_header(&header_path(&dir(data)))? {
            return Ok(h);
        }
        let folder = guard(&self.place).clone();
        let mut h =
            read_header(&folder.join(vaultdir::HEADER_COPY))?.ok_or("There is no vault yet.")?;
        h["folder"] = json!(folder.to_string_lossy());
        h["hide"] = json!(false);
        Ok(h)
    }

    /// Opens the vault with its password: `{ files, moved? }`, where `moved` tells what the move
    /// from the storage before 3.4 did.
    pub fn unlock(&self, data: &Path, password: Zeroizing<String>) -> Result<Value, String> {
        let header = self.header(data)?;
        let key = unwrap_key(&header, "pass", AAD_PASS, password.as_bytes())?
            .ok_or("That password is not right.")?;
        self.finish_unlock(data, header, key)
    }

    /// Opens the vault with its recovery key and sets a new password.
    pub fn recover(
        &self,
        data: &Path,
        code: Zeroizing<String>,
        new_password: Zeroizing<String>,
    ) -> Result<Value, String> {
        check_password(&new_password)?;
        let mut header = self.header(data)?;
        let bytes = recovery_bytes(&code)
            .ok_or("That is not a recovery key: it has 32 letters and digits.")?;
        let key = unwrap_key(&header, "recovery", AAD_RECOVERY, &*bytes)?
            .ok_or("That recovery key is not right.")?;
        header["pass"] = wrap_key(&key, AAD_PASS, new_password.as_bytes(), kdf_now())?;
        save_header(&dir(data), &header)?;
        self.finish_unlock(data, header, key)
    }

    fn finish_unlock(&self, data: &Path, mut header: Value, key: Key) -> Result<Value, String> {
        let vdir = dir(data);
        let mut moved = None;
        if version_of(&header) == 1 {
            let folder = guard(&self.place).clone();
            moved = Some(vaultold::move_over(&vdir, &folder, &key, &header)?);
            header["version"] = json!(FORMAT_VERSION);
            header["id"] = json!(vaultdir::hex(&vaultdir::vault_id(&key)));
            header["folder"] = json!(folder.to_string_lossy());
            header["hide"] = json!(false);
            if let Some(o) = header.as_object_mut() {
                o.remove("index");
            }
            // from here on it is a 3.4 vault; a stop before this line leaves the old one whole
            save_header(&vdir, &header)?;
        } else if !header_path(&vdir).exists() {
            save_header(&vdir, &header)?;
        }
        vaultold::set_aside(&vdir);
        let folder = folder_of(&header);
        let id = vaultdir::hex(&vaultdir::vault_id(&key));
        if folder.is_dir() && holds(&folder, &id) != Some(false) {
            if let Err(e) = save_copy(&folder, &header) {
                eprintln!("vault: {e}");
            }
        }
        vaultdir::clean_parts(&folder);
        let mut o = Open::new(folder, header["hide"] == true, key);
        let mut out = json!({ "files": o.list() });
        if let Some(m) = moved {
            out["moved"] = m;
        }
        *guard(&self.open) = Some(o);
        // copies another program still had open when the vault locked
        self.keep_changes();
        Ok(out)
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
        let mut header = read_header(&header_path(&vdir))?.ok_or("There is no vault yet.")?;
        let key = unwrap_key(&header, "pass", AAD_PASS, old.as_bytes())?
            .ok_or("The current password is not right.")?;
        header["pass"] = wrap_key(&key, AAD_PASS, new.as_bytes(), kdf_now())?;
        save_header(&vdir, &header)?;
        let folder = folder_of(&header);
        if version_of(&header) > 1 && folder.is_dir() {
            save_copy(&folder, &header)?;
        }
        if let Some(o) = guard(&self.open).as_mut() {
            o.used = Instant::now();
        }
        Ok(())
    }

    /// Keeps changes made in other programs, wipes the key and deletes the copies those programs
    /// had. Returns the names of files whose changes could not be kept: their copies stay, and are
    /// tried again when the vault is next unlocked.
    pub fn lock(&self) -> Vec<String> {
        let failed = self.keep_changes();
        guard(&self.open).take();
        let mut g = guard(&self.outside);
        g.retain(|c| {
            if !failed.contains(&c.name) {
                // Windows refuses while the other program still has the file open
                let _ = fs::remove_file(&c.copy);
            }
            c.copy.exists()
        });
        let keep: HashSet<PathBuf> = g
            .iter()
            .filter_map(|c| c.copy.parent().map(Path::to_path_buf))
            .collect();
        if keep.is_empty() {
            clear_open_dir();
        } else {
            for e in fs::read_dir(open_dir()).into_iter().flatten().flatten() {
                if !keep.contains(&e.path()) {
                    let _ = fs::remove_dir_all(e.path());
                }
            }
        }
        failed
    }

    /// Seals copies that another program changed back into the vault. Does nothing while locked.
    /// Returns the names of those that could not be kept. Lock order: `outside`, then `open`.
    pub fn keep_changes(&self) -> Vec<String> {
        let mut failed = Vec::new();
        let mut g = guard(&self.outside);
        if g.is_empty() {
            return failed;
        }
        let mut open = guard(&self.open);
        let Some(o) = open.as_mut() else {
            return failed;
        };
        for c in g.iter_mut() {
            let now = seen(&c.copy);
            if now.is_none() || now == c.seen {
                continue;
            }
            let kept = vaultdir::hash_file(&c.copy).and_then(|sum| {
                if sum != c.sum {
                    let mut f = File::open(&c.copy).map_err(|e| e.to_string())?;
                    let key = o.key.clone();
                    let e = o.find(&c.handle)?;
                    e.front = vaultdir::write_file(&e.path, &key, &e.label(), &mut f)?;
                    e.seen = seen(&e.path);
                    o.used = Instant::now();
                }
                Ok(sum)
            });
            match kept {
                Ok(sum) => {
                    c.sum = sum;
                    c.seen = now;
                }
                Err(e) => {
                    eprintln!("vault: a changed copy could not be kept: {e}");
                    failed.push(c.name.clone());
                }
            }
        }
        failed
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

    /// Encrypts files the user picked into the vault. The originals stay until the user says they
    /// may go (`delete_originals`). Returns `{ files, added: [names], failed: [{ name, error }],
    /// originals: [{ i, name, folder }], programs: [names] }`, where `programs` are parts of
    /// installed programs, whose originals are never offered for deleting.
    pub fn add(&self, paths: &[PathBuf], roots: &Roots) -> Result<Value, String> {
        let mut take = Vec::new();
        let mut failed = Vec::new();
        for p in paths {
            let no = match vaultdir::origin_of(p, roots) {
                Origin::System => {
                    "It belongs to the system or to Helium Workspace, so it was left alone."
                }
                Origin::Vault => {
                    "It is a vault file already. To bring it in, move it to the vault folder."
                }
                at @ (Origin::Ordinary | Origin::Program) => {
                    take.push((p, at, seen(p)));
                    continue;
                }
            };
            failed.push(json!({ "name": name_of(p), "error": no }));
        }
        let items: Vec<(PathBuf, String)> = take
            .iter()
            .map(|(p, _, _)| ((*p).clone(), name_of(p)))
            .collect();
        let (mut out, done) = self.add_all(&items)?;
        let mut programs = Vec::new();
        let mut originals = Vec::new();
        for ((p, at, was), ok) in take.into_iter().zip(done) {
            if ok && at == Origin::Program {
                programs.push(name_of(p));
            } else if ok {
                originals.push((p.clone(), was));
            }
        }
        if let Some(f) = out["failed"].as_array_mut() {
            f.extend(failed);
        }
        out["originals"] = self.set_originals(originals);
        out["programs"] = json!(programs);
        Ok(out)
    }
    /// Encrypts files under the names given (a Library item keeps its title).
    pub fn add_as(&self, items: &[(PathBuf, String)]) -> Result<Value, String> {
        self.add_all(items).map(|(v, _)| v)
    }
    fn add_all(&self, items: &[(PathBuf, String)]) -> Result<(Value, Vec<bool>), String> {
        self.with_open(|o| {
            let (mut added, mut failed, mut done) = (Vec::new(), Vec::new(), Vec::new());
            for (p, name) in items {
                let name = clean_name(name);
                let r = o.add_file(p, &name);
                done.push(r.is_ok());
                match r {
                    Ok(()) => added.push(name),
                    Err(e) => failed.push(json!({ "name": name, "error": e })),
                }
            }
            let v = json!({ "files": o.list(), "added": added, "failed": failed });
            Ok((v, done))
        })
    }

    /// Remembers files that are now encrypted and may be deleted if the user says so. The real
    /// file is kept in mind, not a link to it. Returns `[{ i, name, folder }]` for the page.
    pub(crate) fn set_originals(&self, files: Vec<(PathBuf, Seen)>) -> Value {
        let list: Vec<(PathBuf, Seen)> = files
            .into_iter()
            .map(|(p, s)| (fs::canonicalize(&p).unwrap_or(p), s))
            .collect();
        let out = list
            .iter()
            .enumerate()
            .map(|(i, (p, _))| {
                let folder = p.parent().map(plain_path).unwrap_or_default();
                json!({ "i": i, "name": name_of(p), "folder": folder })
            })
            .collect();
        *guard(&self.originals) = list;
        out
    }
    /// Like `set_originals` for the file Lock a file has just locked, unless it is part of a
    /// program or the system.
    pub(crate) fn locked_original(&self, p: &Path, was: Seen, roots: &Roots) -> Value {
        match vaultdir::origin_of(p, roots) {
            Origin::Ordinary => self.set_originals(vec![(p.to_path_buf(), was)]),
            _ => json!([]),
        }
    }
    /// Deletes the originals the user ticked, for good. One that was written to since it was
    /// encrypted is left alone. Returns `{ deleted, failed: [{ name, error }] }`.
    pub fn delete_originals(&self, which: &[usize]) -> Value {
        let list = std::mem::take(&mut *guard(&self.originals));
        let mut deleted = 0;
        let mut failed = Vec::new();
        for (p, was) in which.iter().filter_map(|i| list.get(*i)) {
            let r = if was.is_none() || seen(p) != *was {
                Err("It was changed after it was encrypted, so it was not deleted.".to_string())
            } else {
                fs::remove_file(p).map_err(|e| format!("Could not delete it: {e}"))
            };
            match r {
                Ok(()) => deleted += 1,
                Err(e) => failed.push(json!({ "name": name_of(p), "error": e })),
            }
        }
        json!({ "deleted": deleted, "failed": failed })
    }

    /// Makes a file inside the vault: `{ id, files }`. Its words are never on disk unencrypted.
    pub fn new_file(&self, name: &str, bytes: &[u8]) -> Result<Value, String> {
        self.with_open(|o| {
            let id = o.put(&clean_name(name), &mut &bytes[..])?;
            Ok(json!({ "id": id, "files": o.list() }))
        })
    }
    /// Replaces a file's contents (the editors save through this): `{ size, modified }`
    pub fn save(&self, id: &str, bytes: &[u8]) -> Result<Value, String> {
        self.with_open(|o| {
            let key = o.key.clone();
            let e = o.find(id)?;
            if !e.path.exists() {
                return Err("That file is no longer in the vault folder.".into());
            }
            e.front = vaultdir::write_file(&e.path, &key, &e.label(), &mut &bytes[..])?;
            e.seen = seen(&e.path);
            Ok(json!({ "size": e.front.size, "modified": e.seen.map_or(0, |(_, t)| ms(t)) }))
        })
    }

    /// Decrypts a file into memory, for showing in the app (at most 300 MB).
    pub fn read(&self, id: &str) -> Result<Zeroizing<Vec<u8>>, String> {
        self.with_open(|o| {
            let e = o.find(id)?;
            if e.front.size > VIEW_MAX {
                return Err(
                    "This file is too big to show here (over 300 MB). Use “Save a copy…”.".into(),
                );
            }
            let mut out = Zeroizing::new(Vec::with_capacity(e.front.size as usize));
            vaultdir::open_to(&e.path, &e.front, &mut *out)?;
            Ok(out)
        })
    }

    /// Writes a decrypted copy to `dest` (via a temporary name, so a failure leaves nothing).
    pub fn export(&self, id: &str, dest: &Path) -> Result<(), String> {
        self.with_open(|o| {
            let e = o.find(id)?;
            write_plain(e, dest)
        })
    }

    /// Decrypts a file into the private temporary folder and returns its path, for opening in
    /// its usual program. Changes saved there come back into the vault (`keep_changes`). The copy
    /// is deleted when the vault locks, on exit and at the next start.
    pub fn open_copy(&self, id: &str) -> Result<PathBuf, String> {
        let copy = self.with_open(|o| {
            let e = o.find(id)?;
            let r: [u8; 16] = random()?;
            let sub = open_dir().join(vaultdir::hex(&r));
            make_private_dir(&sub)?;
            let dest = sub.join(&e.name);
            write_plain(e, &dest)?;
            Ok(Outside {
                handle: id.to_string(),
                name: e.name.clone(),
                sum: vaultdir::hash_file(&dest)?,
                seen: seen(&dest),
                copy: dest,
            })
        })?;
        let path = copy.copy.clone();
        // after `open` is let go: the order is `outside`, then `open`
        let mut g = guard(&self.outside);
        g.retain(|c| c.copy.exists());
        g.push(copy);
        Ok(path)
    }

    /// Gives a file another name, inside it and in the folder.
    pub fn rename(&self, id: &str, name: &str) -> Result<Value, String> {
        self.with_open(|o| {
            let (key, hide) = (o.key.clone(), o.hide);
            o.find(id)?.rename(&key, &clean_name(name), hide)?;
            Ok(o.list())
        })
    }

    /// Deletes a file from the vault for good.
    pub fn delete(&self, id: &str) -> Result<Value, String> {
        self.with_open(|o| {
            let e = o.find(id)?;
            match fs::remove_file(&e.path) {
                Ok(()) => {}
                Err(e) if e.kind() == io::ErrorKind::NotFound => {}
                Err(e) => return Err(format!("Could not delete it: {e}")),
            }
            Ok(o.list())
        })
    }

    /// Shows names in the folder (`Notes.txt.hwvault`) or hides them (letters and digits).
    /// Returns the list; files that could not be renamed keep their old name in the folder.
    pub fn hide_names(&self, data: &Path, hide: bool) -> Result<Value, String> {
        self.with_open(|o| {
            let vdir = dir(data);
            let mut header = read_header(&header_path(&vdir))?.ok_or("There is no vault yet.")?;
            header["hide"] = json!(hide);
            save_header(&vdir, &header)?;
            o.hide = hide;
            o.scan();
            let key = o.key.clone();
            let mut failed = Vec::new();
            for e in &mut o.files {
                let name = e.name.clone();
                if let Err(err) = e.rename(&key, &name, hide) {
                    failed.push(json!({ "name": name, "error": err }));
                }
            }
            Ok(json!({ "files": o.list(), "failed": failed }))
        })
    }

    /// Moves the vault to another folder. When the old folder is not there (a drive that was
    /// taken out, a folder moved in Explorer), a folder that holds this vault is taken as it is.
    pub fn move_to(&self, data: &Path, chosen: &Path) -> Result<Value, String> {
        self.with_open(|o| {
            let to = vaultdir::folder_for(chosen);
            let id = vaultdir::hex(&vaultdir::vault_id(&o.key));
            let here = |p: &Path| fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf());
            let there = holds(&to, &id);
            if there == Some(false) {
                return Err("That folder holds another vault. Choose a different one.".into());
            }
            let gone = !o.folder.is_dir();
            if !gone && here(&to).starts_with(here(&o.folder)) {
                return Err("That is the vault folder already, or a folder inside it.".into());
            }
            let vdir = dir(data);
            let mut header = read_header(&header_path(&vdir))?.ok_or("There is no vault yet.")?;
            fs::create_dir_all(&to).map_err(|e| format!("Could not make the folder: {e}"))?;
            save_copy(&to, &header)?;
            let mut done: Vec<(PathBuf, PathBuf)> = Vec::new();
            let undo = |done: &[(PathBuf, PathBuf)]| {
                for (from, at) in done.iter().rev() {
                    if let Err(e) = vaultdir::move_file(at, from) {
                        eprintln!("vault: a file could not be moved back: {e}");
                    }
                }
            };
            if !gone {
                for from in vaultdir::files_in(&o.folder) {
                    let at = o.new_place(&from, &to);
                    let moved = at
                        .parent()
                        .map_or(Ok(()), fs::create_dir_all)
                        .map_err(|e| format!("Could not make the folder: {e}"))
                        .and_then(|()| vaultdir::move_file(&from, &at));
                    if let Err(e) = moved {
                        undo(&done);
                        return Err(format!("Nothing was moved. {}: {e}", name_of(&from)));
                    }
                    done.push((from, at));
                }
            }
            header["folder"] = json!(to.to_string_lossy());
            if let Err(e) = save_header(&vdir, &header) {
                undo(&done);
                return Err(e);
            }
            let old = std::mem::replace(&mut o.folder, to);
            if !gone {
                let _ = fs::remove_file(old.join(vaultdir::HEADER_COPY));
                remove_empty(&old);
            }
            Ok(o.list())
        })
    }

    /// Deletes the files kept from before 3.4 (they are encrypted with the password of then).
    pub fn delete_kept(&self, data: &Path) -> Result<(), String> {
        self.with_open(|_| {
            fs::remove_dir_all(vaultold::kept(&dir(data)))
                .map_err(|e| format!("Could not delete them: {e}"))
        })
    }

    /// The vault folder, or one file in it, for showing in Explorer or Finder
    pub fn place_of(&self, id: Option<&str>) -> Result<PathBuf, String> {
        self.with_open(|o| match id {
            Some(id) => o.find(id).map(|e| e.path.clone()),
            None if o.folder.is_dir() => Ok(o.folder.clone()),
            None => Err(NO_FOLDER.into()),
        })
    }

    // -------- files double-clicked in Explorer or Finder

    /// Keeps the `.hwvault` and `.hwlock` files among what the app was started with. True when
    /// there are any. Anything else is ignored: these come from outside.
    pub fn arrive(&self, args: impl IntoIterator<Item = PathBuf>) -> bool {
        const AT_MOST: usize = 20;
        let mut g = guard(&self.arrived);
        for p in args {
            let ours = vaultdir::is_vault_file(&p)
                || p.extension()
                    .is_some_and(|e| e.eq_ignore_ascii_case(LOCK_EXT));
            if ours && p.is_file() && g.len() < AT_MOST {
                g.push(p);
            }
        }
        !g.is_empty()
    }
    /// What arrived, for the page: `{ vault: [names], locks: [names] }`. The locks become the
    /// picked files (Unlock a file). When this computer has no vault yet but the file's folder
    /// holds one, that becomes the place, so the password is all that is asked.
    pub fn arrivals(&self, data: &Path) -> Value {
        let all = std::mem::take(&mut *guard(&self.arrived));
        let (vault, locks): (Vec<_>, Vec<_>) =
            all.into_iter().partition(|p| vaultdir::is_vault_file(p));
        if let Some(d) = vault.first().and_then(|p| p.parent()) {
            if !header_path(&dir(data)).exists() && d.join(vaultdir::HEADER_COPY).exists() {
                self.set_place(d.to_path_buf());
            }
        }
        let names: Vec<String> = vault.iter().map(|p| name_of(p)).collect();
        if !vault.is_empty() {
            *guard(&self.visits) = vault;
        }
        let locks = if locks.is_empty() {
            Vec::new()
        } else {
            self.set_picked(locks)
        };
        json!({ "vault": names, "locks": locks })
    }
    /// Once the vault is open: the files that were double-clicked, as list entries. One that is
    /// outside the vault folder but belongs to this vault opens too.
    pub fn visit(&self) -> Result<Value, String> {
        self.with_open(|o| {
            let paths = std::mem::take(&mut *guard(&self.visits));
            let (mut files, mut failed) = (Vec::new(), Vec::new());
            if !paths.is_empty() {
                o.scan();
            }
            for p in paths {
                let real = fs::canonicalize(&p).unwrap_or_else(|_| p.clone());
                let same = |e: &&Entry| fs::canonicalize(&e.path).is_ok_and(|x| x == real);
                if let Some(e) = o.files.iter().chain(&o.guests).find(same) {
                    files.push(e.json(&o.folder));
                    continue;
                }
                match vaultdir::read_front(&p, &o.key) {
                    Ok(front) => {
                        let r: [u8; 8] = random()?;
                        let e = Entry::new(format!("guest-{}", vaultdir::hex(&r)), p, front);
                        files.push(e.json(&o.folder));
                        o.guests.push(e);
                    }
                    Err(b) => failed.push(json!({ "name": name_of(&p), "error": b.text() })),
                }
            }
            Ok(json!({ "files": files, "failed": failed }))
        })
    }
}

impl Entry {
    fn rename(&mut self, key: &Key, name: &str, hide: bool) -> Result<(), String> {
        if name != self.front.name {
            self.front = vaultdir::rename_inside(&self.path, key, &self.front, name)?;
        }
        let folder = self
            .path
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_default();
        let to = vaultdir::free_path(&folder, name, &self.front.id, hide, Some(&self.path));
        if to != self.path {
            vaultdir::put_in_place(&self.path, &to)?;
            self.path = to;
        }
        self.name = name.to_string();
        self.kind = kind_of(name);
        self.seen = seen(&self.path);
        Ok(())
    }
}

impl Open {
    fn new(folder: PathBuf, hide: bool, key: Key) -> Open {
        Open {
            folder,
            hide,
            key,
            files: Vec::new(),
            guests: Vec::new(),
            bad: Vec::new(),
            used: Instant::now(),
        }
    }
    /// Where a file of the folder goes in another one: the same place inside it, under a free name
    fn new_place(&self, from: &Path, to: &Path) -> PathBuf {
        let rel = from.strip_prefix(&self.folder).unwrap_or(from);
        let at = to.join(rel);
        if !at.exists() {
            return at;
        }
        let stem = at
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_default();
        (2..1000)
            .map(|n| at.with_file_name(format!("{stem} ({n}).{}", vaultdir::EXT)))
            .find(|p| !p.exists())
            .unwrap_or(at)
    }
}

/// Removes a folder and the folders in it when nothing but folders is left
fn remove_empty(d: &Path) {
    for e in fs::read_dir(d).into_iter().flatten().flatten() {
        if e.file_type().is_ok_and(|t| t.is_dir()) {
            remove_empty(&e.path());
        }
    }
    let _ = fs::remove_dir(d);
}

/// A path as people write it: Windows' canonical form starts with `\\?\`
fn plain_path(p: &Path) -> String {
    let s = p.to_string_lossy();
    match s.strip_prefix(r"\\?\UNC\") {
        Some(rest) => format!(r"\\{rest}"),
        None => s.strip_prefix(r"\\?\").unwrap_or(&s).to_string(),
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

/// Decrypts to `dest` through `dest.part`, removed again if anything fails.
fn write_plain(e: &Entry, dest: &Path) -> Result<(), String> {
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
            vaultdir::open_to(&e.path, &e.front, &mut w)?;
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
    // read back before it counts: the original may be deleted after this
    let mut f = io::BufReader::new(File::open(part).map_err(|e| e.to_string())?);
    let mut line = Vec::new();
    f.read_until(b'\n', &mut line).map_err(|e| e.to_string())?; // the magic ends with one
    f.read_until(b'\n', &mut line).map_err(|e| e.to_string())?;
    open_stream(key, prefix, AAD_LOCK, &mut f, &mut io::sink())?;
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
        let d = std::env::temp_dir().join(format!(
            "hw-vault-{tag}-{}",
            vaultdir::hex(&random::<8>().expect("id"))
        ));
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

    /// A vault in `t/Helium Vault`, unlocked
    fn vault_in(t: &Tmp) -> (Vault, Zeroizing<String>) {
        let v = Vault::default();
        v.set_place(folder(t));
        let rec = v.create(&t.0, pw("correct horse")).expect("create");
        (v, rec)
    }
    fn folder(t: &Tmp) -> PathBuf {
        t.0.join("Helium Vault")
    }
    fn no_roots() -> Roots {
        Roots {
            system: vec![],
            programs: vec![],
        }
    }
    fn names_in(d: &Path) -> Vec<String> {
        let mut v: Vec<String> = fs::read_dir(d)
            .expect("dir")
            .flatten()
            .map(|e| e.file_name().to_string_lossy().to_string())
            .filter(|n| n != vaultdir::HEADER_COPY)
            .collect();
        v.sort();
        v
    }
    fn first_id(v: &Value) -> String {
        v["files"][0]["id"].as_str().expect("id").to_string()
    }

    #[test]
    fn vault_create_add_read_rename_delete_lock_unlock() {
        let t = tmp("v");
        let v = Vault::default();
        v.set_place(folder(&t));
        assert!(v.create(&t.0, pw("short")).is_err(), "too short");
        assert!(!folder(&t).exists());
        let rec = v.create(&t.0, pw("correct horse")).expect("create");
        assert!(
            v.create(&t.0, pw("correct horse")).is_err(),
            "only one vault"
        );
        let src = t.0.join("paper.pdf");
        let body: Vec<u8> = (0..PIECE + 5).map(|i| (i % 256) as u8).collect();
        fs::write(&src, &body).expect("write");
        let r = v
            .add(&[src.clone(), t.0.join("missing.txt")], &no_roots())
            .expect("add");
        assert_eq!(r["added"], json!(["paper.pdf"]));
        assert_eq!(r["failed"].as_array().map(Vec::len), Some(1));
        assert_eq!(names_in(&folder(&t)), ["paper.pdf.hwvault"]);
        assert!(src.exists(), "the original stays until the user says so");
        let id = first_id(&r);
        assert_eq!(r["files"][0]["kind"], "pdf");
        assert_eq!(*v.read(&id).expect("read"), body);
        let sealed = fs::read(folder(&t).join("paper.pdf.hwvault")).expect("sealed");
        assert!(!sealed.windows(64).any(|w| w == &body[1000..1064]));
        let r = v.rename(&id, "notes/../x:y.txt").expect("rename");
        assert_eq!(r[0]["name"], "notes_.._x_y.txt");
        assert_eq!(r[0]["kind"], "text");
        assert_eq!(names_in(&folder(&t)), ["notes_.._x_y.txt.hwvault"]);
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
        let r = v.unlock(&t.0, pw("correct horse")).expect("unlock");
        assert_eq!(first_id(&r), id, "it is the same file after a lock");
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
        assert!(names_in(&folder(&t)).is_empty());
        assert_eq!(v.status(&t.0).expect("status")["files"], json!([]));
    }

    #[test]
    fn originals_go_only_when_asked_and_unchanged() {
        let t = tmp("o");
        let (v, _) = vault_in(&t);
        let f = |n: &str, b: &str| {
            let p = t.0.join(n);
            fs::write(&p, b).expect("w");
            p
        };
        let (a, b, c) = (f("a.txt", "a"), f("b.txt", "b"), f("c.txt", "c"));
        let sys = t.0.join("sys");
        fs::create_dir(&sys).expect("d");
        let s = f("sys/s.txt", "s");
        let prog = t.0.join("prog");
        fs::create_dir(&prog).expect("d");
        let p = f("prog/p.txt", "p");
        let real = |p: &Path| fs::canonicalize(p).expect("real");
        let roots = Roots {
            system: vec![real(&sys)],
            programs: vec![real(&prog)],
        };
        let r = v
            .add(
                &[a.clone(), b.clone(), c.clone(), s.clone(), p.clone()],
                &roots,
            )
            .expect("add");
        assert_eq!(r["added"].as_array().map(Vec::len), Some(4));
        assert_eq!(r["programs"], json!(["p.txt"]));
        assert_eq!(r["failed"][0]["name"], "s.txt");
        assert_eq!(r["originals"].as_array().map(Vec::len), Some(3));
        assert_eq!(r["originals"][1]["name"], "b.txt");
        fs::write(&b, "b, and more since").expect("w");
        let d = v.delete_originals(&[0, 1, 99]);
        assert_eq!(d["deleted"], 1);
        assert_eq!(d["failed"][0]["name"], "b.txt");
        assert!(!a.exists() && b.exists() && c.exists() && s.exists() && p.exists());
        assert_eq!(v.delete_originals(&[2])["deleted"], 0, "asked once");
        assert!(c.exists());
    }

    #[test]
    fn files_written_in_the_vault_are_never_readable_on_disk() {
        let t = tmp("w");
        let (v, _) = vault_in(&t);
        let r = v.new_file("Diary.txt", b"").expect("new");
        let id = r["id"].as_str().expect("id").to_string();
        assert_eq!(names_in(&folder(&t)), ["Diary.txt.hwvault"]);
        for words in ["dear diary", "", "dear diary, a longer day"] {
            v.save(&id, words.as_bytes()).expect("save");
            assert_eq!(*v.read(&id).expect("read"), words.as_bytes());
        }
        let raw = fs::read(folder(&t).join("Diary.txt.hwvault")).expect("raw");
        assert!(!raw.windows(5).any(|w| w == b"diary"));
        assert_eq!(
            v.new_file("Diary.txt", b"x").expect("2")["files"][1]["name"],
            "Diary.txt"
        );
        // the file goes away under the editor: the save fails and says so
        for n in names_in(&folder(&t)) {
            fs::remove_file(folder(&t).join(n)).expect("rm");
        }
        assert!(v.save(&id, b"lost").unwrap_err().contains("no longer"));
        assert_eq!(
            v.rename(&id, "x").unwrap_err(),
            "That file is no longer in the vault folder."
        );
    }

    #[test]
    fn the_folder_may_be_changed_by_hand() {
        let t = tmp("h");
        let (v, _) = vault_in(&t);
        let f = folder(&t);
        let id = v.new_file("One.txt", b"one").expect("n")["id"]
            .as_str()
            .expect("id")
            .to_string();
        // renamed in Explorer while it is being edited
        fs::rename(f.join("One.txt.hwvault"), f.join("Uno.txt.hwvault")).expect("mv");
        v.save(&id, b"uno").expect("saved where it is now");
        let list = v.status(&t.0).expect("s");
        assert_eq!(list["files"][0]["name"], "Uno.txt");
        // copied, and one of the two moved to a folder inside
        fs::create_dir(f.join("Sub")).expect("d");
        fs::copy(f.join("Uno.txt.hwvault"), f.join("Sub/Uno.txt.hwvault")).expect("cp");
        let list = v.status(&t.0).expect("s");
        let two = list["files"].as_array().expect("a");
        assert_eq!(two.len(), 2);
        let other = two.iter().find(|x| x["id"] != json!(id)).expect("2nd");
        assert_eq!(other["in"], "Sub");
        v.save(other["id"].as_str().expect("id"), b"dos")
            .expect("save");
        assert_eq!(*v.read(&id).expect("r"), b"uno", "the copy is its own file");
        // something else and a broken file: left alone, the broken one named
        fs::write(f.join("mine.docx"), b"x").expect("w");
        fs::write(f.join("bad.hwvault"), b"nonsense").expect("w");
        let list = v.status(&t.0).expect("s");
        assert_eq!(list["bad"][0]["name"], "bad.hwvault");
        v.lock();
        v.unlock(&t.0, pw("correct horse")).expect("u");
        assert!(f.join("mine.docx").exists() && f.join("bad.hwvault").exists());
    }

    #[test]
    fn names_can_be_hidden_and_shown_again() {
        let t = tmp("n");
        let (v, _) = vault_in(&t);
        v.new_file("Private plans.txt", b"x").expect("n");
        v.new_file("Private plans.txt", b"y").expect("n");
        let r = v.hide_names(&t.0, true).expect("hide");
        assert_eq!(r["failed"], json!([]));
        let mut known: Vec<&str> = r["files"]
            .as_array()
            .expect("a")
            .iter()
            .filter_map(|f| f["name"].as_str())
            .collect();
        known.sort_unstable();
        assert_eq!(known, ["Private plans (2).txt", "Private plans.txt"]);
        v.new_file("Third.txt", b"z").expect("n");
        let hidden = names_in(&folder(&t));
        assert_eq!(hidden.len(), 3);
        assert!(hidden.iter().all(|n| n.len() == 32 + 8), "{hidden:?}");
        v.lock();
        v.unlock(&t.0, pw("correct horse")).expect("u");
        assert_eq!(v.status(&t.0).expect("s")["hide"], true);
        v.hide_names(&t.0, false).expect("show");
        assert_eq!(
            names_in(&folder(&t)),
            [
                "Private plans (2).txt.hwvault",
                "Private plans.txt.hwvault",
                "Third.txt.hwvault"
            ]
        );
    }

    #[test]
    fn the_folder_moves_and_opens_on_another_computer() {
        let t = tmp("m");
        let (v, rec) = vault_in(&t);
        let id = v.new_file("a.txt", b"aaa").expect("n")["id"]
            .as_str()
            .expect("id")
            .to_string();
        fs::write(folder(&t).join("mine.docx"), b"x").expect("w");
        let usb = t.0.join("usb");
        fs::create_dir(&usb).expect("d");
        let new = usb.join("Helium Vault");
        assert!(v.move_to(&t.0, &folder(&t)).is_err(), "there already");
        v.move_to(&t.0, &usb).expect("move");
        assert_eq!(names_in(&new), ["a.txt.hwvault"]);
        assert_eq!(
            names_in(&folder(&t)),
            ["mine.docx"],
            "only its own files go"
        );
        assert_eq!(*v.read(&id).expect("r"), b"aaa");
        // the drive is taken out: the vault still unlocks, and says the folder is not there
        let away = t.0.join("away");
        fs::rename(&usb, &away).expect("unplug");
        v.lock();
        v.unlock(&t.0, pw("correct horse")).expect("u");
        let s = v.status(&t.0).expect("s");
        assert_eq!((&s["found"], &s["files"]), (&json!(false), &json!([])));
        assert!(v.new_file("b.txt", b"b").unwrap_err().contains("not there"));
        v.move_to(&t.0, &away).expect("found again");
        assert_eq!(*v.read(&id).expect("r"), b"aaa");
        // a computer that has never seen it: the folder and the password are enough
        let pc2 = t.0.join("pc2");
        for secret in 0..2 {
            let w = Vault::default();
            w.set_place(vaultdir::folder_for(&away));
            assert_eq!(w.status(&pc2).expect("s")["adopt"], true);
            assert!(w.create(&pc2, pw("something else")).is_err(), "not over it");
            if secret == 0 {
                w.unlock(&pc2, pw("correct horse")).expect("password");
            } else {
                w.recover(&pc2, rec.clone(), pw("brand new one"))
                    .expect("key");
            }
            assert_eq!(*w.read(&id).expect("r"), b"aaa");
            fs::remove_dir_all(dir(&pc2)).expect("forget");
        }
        // another vault's folder is never taken or written over
        let t2 = tmp("m2");
        let (w, _) = vault_in(&t2);
        assert!(v
            .move_to(&t.0, &t2.0)
            .unwrap_err()
            .contains("another vault"));
        drop(w);
    }

    #[test]
    fn an_older_vault_moves_over_whole_and_only_once_done() {
        let t = tmp("old");
        let vdir = dir(&t.0);
        let key: Key = Zeroizing::new(random().expect("r"));
        let rec: [u8; RECOVERY_BYTES] = random().expect("r");
        let big: Vec<u8> = (0..2 * PIECE).map(|i| (i % 253) as u8).collect();
        let wraps = (
            wrap_key(&key, AAD_PASS, b"old password", kdf_now()).expect("w"),
            wrap_key(&key, AAD_RECOVERY, &rec, kdf_now()).expect("w"),
        );
        let old = vaultold::tests::make_v1(
            &vdir,
            &key,
            wraps,
            &[
                ("a.txt", b"alpha".to_vec()),
                ("big.bin", big.clone()),
                ("same.txt", b"1".to_vec()),
                ("same.txt", b"2".to_vec()),
                ("gone.txt", b"gone".to_vec()),
                ("hurt.txt", b"hurt".to_vec()),
                ("", Vec::new()),
            ],
        );
        fs::remove_file(&old[4]).expect("rm");
        let mut h = fs::read(&old[5]).expect("r");
        *h.last_mut().expect("l") ^= 1;
        fs::write(&old[5], h).expect("w");
        let v = Vault::default();
        // the chosen place cannot be used: nothing changes
        let blocked = t.0.join("a file");
        fs::write(&blocked, b"x").expect("w");
        v.set_place(blocked.join("Helium Vault"));
        assert_eq!(v.status(&t.0).expect("s")["old"], true);
        assert!(v.unlock(&t.0, pw("old password")).is_err());
        assert!(old[0].exists() && v.status(&t.0).expect("s")["old"] == true);
        // a move that was stopped after two files
        v.set_place(folder(&t));
        assert_eq!(
            v.unlock(&t.0, pw("wrong one")).unwrap_err(),
            "That password is not right."
        );
        assert!(!folder(&t).exists());
        let header = read_header(&header_path(&vdir)).expect("h").expect("some");
        vaultold::move_over(&vdir, &folder(&t), &key, &header).expect("first go");
        fs::remove_file(folder(&t).join("big.bin.hwvault")).expect("rm");
        // the unlock finishes it, without doubles
        let r = v.unlock(&t.0, pw("old password")).expect("unlock");
        assert_eq!(r["moved"]["count"], 5);
        assert_eq!(r["moved"]["failed"].as_array().map(Vec::len), Some(2));
        assert_eq!(
            names_in(&folder(&t)),
            [
                "a.txt.hwvault",
                "big.bin.hwvault",
                "file.hwvault",
                "same (2).txt.hwvault",
                "same.txt.hwvault"
            ]
        );
        let find = |n: &str| {
            r["files"]
                .as_array()
                .expect("a")
                .iter()
                .find(|f| f["name"] == n)
                .and_then(|f| f["id"].as_str())
                .expect("id")
                .to_string()
        };
        assert_eq!(*v.read(&find("big.bin")).expect("r"), big);
        assert_eq!(*v.read(&find("a.txt")).expect("r"), b"alpha");
        // the old files are kept, whole, until the user says so
        let kept = vaultold::kept(&vdir);
        assert_eq!(names_in(&kept).len(), 7, "six files and their header");
        assert!(!old[0].exists());
        let s = v.status(&t.0).expect("s");
        assert_eq!((&s["old"], &s["kept"]), (&json!(false), &json!(true)));
        v.delete_kept(&t.0).expect("delete");
        assert_eq!(v.status(&t.0).expect("s")["kept"], false);
        v.lock();
        let r = v.unlock(&t.0, pw("old password")).expect("again");
        assert!(r.get("moved").is_none());
        v.recover(&t.0, recovery_text(&rec), pw("new password"))
            .expect("the recovery key of then still works");
    }

    #[test]
    fn a_changed_or_newer_header_is_refused() {
        let t = tmp("s");
        let (v, _) = vault_in(&t);
        v.lock();
        let p = header_path(&dir(&t.0));
        let good: Value = serde_json::from_slice(&fs::read(&p).expect("r")).expect("j");
        let write = |h: &Value| fs::write(&p, serde_json::to_vec(h).expect("j")).expect("w");
        let mut h = good.clone();
        h["version"] = json!(FORMAT_VERSION + 1);
        write(&h);
        assert!(v.status(&t.0).unwrap_err().contains("newer version"));
        h = good.clone();
        h["pass"]["sealed"] = json!(B64.encode([1u8; 48]));
        write(&h);
        assert!(v.unlock(&t.0, pw("correct horse")).is_err());
        write(&good);
        v.unlock(&t.0, pw("correct horse")).expect("good again");
    }

    #[test]
    fn double_clicked_files_wait_for_the_password() {
        let t = tmp("dc");
        let (v, _) = vault_in(&t);
        v.new_file("in.txt", b"inside").expect("n");
        let inside = folder(&t).join("in.txt.hwvault");
        let outside = t.0.join("copy.txt.hwvault");
        fs::copy(&inside, &outside).expect("cp");
        let t2 = tmp("dc2");
        let (w, _) = vault_in(&t2);
        w.new_file("theirs.txt", b"x").expect("n");
        let theirs = folder(&t2).join("theirs.txt.hwvault");
        let lock = t.0.join("x.pdf.hwlock");
        fs::write(&lock, b"x").expect("w");
        v.lock();
        assert!(!v.arrive([
            t.0.join("setup.exe"),
            "--hidden".into(),
            t.0.join("no.hwvault")
        ]));
        assert!(v.arrive([inside, outside.clone(), theirs.clone(), lock]));
        let a = v.arrivals(&t.0);
        assert_eq!(a["vault"].as_array().map(Vec::len), Some(3));
        assert_eq!(a["locks"], json!(["x.pdf.hwlock"]));
        assert_eq!(v.arrivals(&t.0)["vault"], json!([]), "told once");
        assert!(v.visit().is_err(), "locked");
        v.unlock(&t.0, pw("correct horse")).expect("u");
        let r = v.visit().expect("visit");
        assert_eq!(r["files"][0]["name"], "in.txt");
        assert_eq!(r["failed"][0]["name"], "theirs.txt.hwvault");
        let guest = r["files"][1]["id"].as_str().expect("id").to_string();
        v.save(&guest, b"changed").expect("a guest can be edited");
        let list = v.status(&t.0).expect("s");
        assert_eq!(list["files"].as_array().map(Vec::len), Some(1));
        assert_eq!(*v.read(&first_id(&list)).expect("r"), b"inside");
        // on a computer with no vault yet, the file's own folder becomes the place
        let pc = t.0.join("pc");
        let n = Vault::default();
        n.arrive([theirs]);
        n.arrivals(&pc);
        assert_eq!(n.status(&pc).expect("s")["adopt"], true);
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
    fn copies_opened_outside_bring_changes_back_and_go() {
        let t = tmp("c");
        let (v, _) = vault_in(&t);
        let r = v.new_file("sheet.xlsx", b"cells").expect("add");
        let id = r["id"].as_str().expect("id").to_string();
        let copy = v.open_copy(&id).expect("open");
        assert_eq!(
            name_of(&copy),
            "sheet.xlsx",
            "its name, for the other program"
        );
        assert!(copy.starts_with(open_dir()));
        assert_eq!(fs::read(&copy).expect("read"), b"cells");
        assert!(v.keep_changes().is_empty());
        fs::write(&copy, b"more cells").expect("w");
        assert!(v.keep_changes().is_empty());
        assert_eq!(*v.read(&id).expect("r"), b"more cells");
        fs::write(&copy, b"the last cells").expect("w");
        assert!(v.lock().is_empty());
        assert!(!copy.exists(), "deleted on lock");
        v.unlock(&t.0, pw("correct horse")).expect("u");
        assert_eq!(*v.read(&id).expect("r"), b"the last cells");
        // the vault's file is gone: the changed copy is not thrown away
        let copy = v.open_copy(&id).expect("open");
        fs::write(&copy, b"only here").expect("w");
        fs::remove_file(folder(&t).join("sheet.xlsx.hwvault")).expect("rm");
        assert_eq!(v.lock(), ["sheet.xlsx"]);
        assert!(copy.exists());
        let _ = fs::remove_dir_all(copy.parent().expect("p"));
    }

    #[test]
    fn real_settings_take_a_bounded_time() {
        // the shipped settings, once: they must finish and give 32 bytes
        let k = derive(b"password", &[1u8; SALT_LEN], KDF).expect("derive");
        assert_eq!(k.len(), KEY_LEN);
    }
}
