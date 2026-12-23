//! The vault's folder (3.4): one encrypted file per file, where the user can see them.
//!
//! Every `.hwvault` file carries all that is needed to open it except the vault key: its own key,
//! its name and the day it was added, sealed with the vault key at the front of the file. So a file
//! can be renamed, moved, copied or backed up like any other, and still opens.
//!
//! This module knows the file format and the folder. It is given keys, never passwords, and keeps
//! nothing: the open vault (its key, its list, what is open elsewhere) is `vault.rs`.
//! Layout and decisions: docs/VAULT.md and decision 053.

use crate::vault::{self, Key, KEY_LEN, NONCE_LEN, PREFIX_LEN, TAG};
use aws_lc_rs::digest;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{self, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};
use zeroize::{Zeroize, Zeroizing};

/// What a vault file's name ends with, after its own ending: `Notes.txt.hwvault`
pub const EXT: &str = "hwvault";
/// The copy of the vault's header kept in the folder: with it and the password the folder opens on
/// any computer that has Helium. It holds no readable key.
pub const HEADER_COPY: &str = "Helium vault key - keep this.json";
/// The folder made when none is chosen
pub const FOLDER_NAME: &str = "Helium Vault";

const MAGIC: &[u8; 8] = b"HWVAULT2";
pub(crate) const ID_LEN: usize = 16;
/// biggest sealed front part read from a file: a name of 255 characters and a key fit many times over
const FRONT_MAX: usize = 16 * 1024;
/// magic, vault id, file id, piece prefix, length of the front part
const FIXED: usize = 8 + ID_LEN + ID_LEN + PREFIX_LEN + 4;
/// folders inside the vault folder are looked into this deep
const DEPTH: usize = 4;
const MAX_FILES: usize = 10_000;
const DAMAGED: &str = "This file is damaged or was changed, so it was not opened.";
/// A file being written has this ending, so a stopped write is never taken for a vault file
const PART: &str = "hwvault-part";
/// a part older than this was left by a run that stopped; a younger one may be another Helium's
const PART_OLD: Duration = Duration::from_secs(60 * 60);

pub(crate) type Id = [u8; ID_LEN];

/// One vault file, as read from the front of it. Its key is wiped when this is dropped.
#[derive(Clone)]
pub(crate) struct Front {
    pub id: Id,
    pub key: Key,
    pub prefix: [u8; PREFIX_LEN],
    /// the name sealed inside; what is shown can follow the name in the folder (`shown_name`)
    pub name: String,
    pub added: u64,
    /// where the pieces start
    pub body: u64,
    /// bytes of the file inside
    pub size: u64,
}

/// Why a `.hwvault` file cannot be read with this vault's key
#[derive(Debug, PartialEq)]
pub(crate) enum Bad {
    OtherVault,
    Damaged,
    Unreadable(String),
}
impl Bad {
    pub fn text(&self) -> String {
        match self {
            Bad::OtherVault => "It belongs to another vault.".into(),
            Bad::Damaged => "It is damaged or was changed.".into(),
            Bad::Unreadable(e) => format!("It could not be read: {e}"),
        }
    }
}

pub(crate) fn hex(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}
fn is_hidden_stem(stem: &str) -> bool {
    stem.len() == ID_LEN * 2 && stem.chars().all(|c| c.is_ascii_hexdigit())
}

/// The vault's public id: made from its key, so the same vault always has the same one, and a
/// file says which vault it belongs to. A hash of 32 random bytes tells nothing about them.
pub(crate) fn vault_id(key: &[u8; KEY_LEN]) -> Id {
    let mut c = digest::Context::new(&digest::SHA256);
    c.update(b"helium-vault id");
    c.update(key);
    let mut id = [0u8; ID_LEN];
    id.copy_from_slice(&c.finish().as_ref()[..ID_LEN]);
    id
}

fn piece_head(id: &Id) -> Vec<u8> {
    [b"helium-vault-file2".as_slice(), id].concat()
}

/// The name to show for a file: the name it has in the folder when it was only renamed there, else
/// the one sealed inside. The ending always comes from inside: renaming `photo.png.hwvault` to
/// `photo.exe.hwvault` must not turn a picture into a program.
pub(crate) fn shown_name(path: &Path, inside: &str) -> String {
    let outer = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default();
    let stem = match outer.len().checked_sub(EXT.len() + 1) {
        Some(at) if outer.is_char_boundary(at) && at > 0 => &outer[..at],
        _ => return inside.to_string(),
    };
    let ext = |s: &str| {
        Path::new(s)
            .extension()
            .map(|e| e.to_string_lossy().to_lowercase())
    };
    if is_hidden_stem(stem) || ext(stem) != ext(inside) {
        inside.to_string()
    } else {
        vault::clean_name(stem)
    }
}

/// Bytes of the file inside, from the length of its pieces; `None` when they cannot be whole.
fn plain_size(pieces: u64) -> Option<u64> {
    let full = (vault::PIECE + TAG) as u64;
    let rest = pieces % full;
    // every file ends with a piece shorter than a full one, even an empty one
    (rest >= TAG as u64).then(|| pieces / full * vault::PIECE as u64 + rest - TAG as u64)
}

// ---------------------------------------------------------------- reading

/// Reads and opens the front of a vault file. Nothing of its contents is read.
pub(crate) fn read_front(path: &Path, vkey: &[u8; KEY_LEN]) -> Result<Front, Bad> {
    let io_bad = |e: io::Error| Bad::Unreadable(e.to_string());
    let mut f = File::open(path).map_err(io_bad)?;
    let len = f.metadata().map_err(io_bad)?.len();
    let mut fixed = [0u8; FIXED];
    f.read_exact(&mut fixed).map_err(|_| Bad::Damaged)?;
    let (magic, rest) = fixed.split_at(8);
    if magic != MAGIC {
        return Err(Bad::Damaged);
    }
    if rest[..ID_LEN] != vault_id(vkey) {
        return Err(Bad::OtherVault);
    }
    let mut id = [0u8; ID_LEN];
    id.copy_from_slice(&rest[ID_LEN..2 * ID_LEN]);
    let mut prefix = [0u8; PREFIX_LEN];
    prefix.copy_from_slice(&rest[2 * ID_LEN..2 * ID_LEN + PREFIX_LEN]);
    let mut n = [0u8; 4];
    n.copy_from_slice(&rest[2 * ID_LEN + PREFIX_LEN..]);
    let n = u32::from_be_bytes(n) as usize;
    if !(NONCE_LEN + TAG..=FRONT_MAX).contains(&n) {
        return Err(Bad::Damaged);
    }
    let mut sealed = Zeroizing::new(vec![0u8; n]);
    f.read_exact(&mut sealed).map_err(|_| Bad::Damaged)?;
    let plain = vault::open_bytes(vkey, &fixed[..FIXED - 4], &mut sealed).ok_or(Bad::Damaged)?;
    let mut v: Value = serde_json::from_slice(&plain).map_err(|_| Bad::Damaged)?;
    let key = v.get("key").and_then(Value::as_str).and_then(vault::key_of);
    if let Some(Value::String(s)) = v.get_mut("key") {
        s.zeroize();
    }
    let body = (FIXED + n) as u64;
    Ok(Front {
        id,
        key: key.ok_or(Bad::Damaged)?,
        prefix,
        name: vault::clean_name(v.get("name").and_then(Value::as_str).unwrap_or("")),
        added: v.get("added").and_then(Value::as_u64).unwrap_or(0),
        body,
        size: len
            .checked_sub(body)
            .and_then(plain_size)
            .ok_or(Bad::Damaged)?,
    })
}

/// Opens the pieces of a file into `w`; returns the plain length. Fails when anything was changed.
pub(crate) fn open_to(path: &Path, front: &Front, w: &mut impl Write) -> Result<u64, String> {
    let mut f =
        File::open(path).map_err(|_| "This file is no longer in the vault folder.".to_string())?;
    f.seek(SeekFrom::Start(front.body))
        .map_err(|_| DAMAGED.to_string())?;
    vault::open_stream(
        &front.key,
        &front.prefix,
        &piece_head(&front.id),
        &mut io::BufReader::new(f),
        w,
    )
}

/// Counts and hashes what passes through it on its way to `w`
struct Hashing<W> {
    w: W,
    sum: digest::Context,
}
impl<W> Hashing<W> {
    fn new(w: W) -> Self {
        Hashing {
            w,
            sum: digest::Context::new(&digest::SHA256),
        }
    }
    fn done(self) -> digest::Digest {
        self.sum.finish()
    }
}
impl<W: Write> Write for Hashing<W> {
    fn write(&mut self, b: &[u8]) -> io::Result<usize> {
        let n = self.w.write(b)?;
        self.sum.update(&b[..n]);
        Ok(n)
    }
    fn flush(&mut self) -> io::Result<()> {
        self.w.flush()
    }
}
impl<R: Read> Read for Hashing<R> {
    fn read(&mut self, b: &mut [u8]) -> io::Result<usize> {
        let n = self.w.read(b)?;
        self.sum.update(&b[..n]);
        Ok(n)
    }
}

/// SHA-256 of a plain file, for telling whether a copy opened elsewhere was changed
pub(crate) fn hash_file(path: &Path) -> Result<Vec<u8>, String> {
    let mut h = Hashing::new(io::sink());
    let mut f = File::open(path).map_err(|e| e.to_string())?;
    io::copy(&mut f, &mut h).map_err(|e| e.to_string())?;
    Ok(h.done().as_ref().to_vec())
}

// ---------------------------------------------------------------- writing

/// What a new or changed file is sealed under
pub(crate) struct Label<'a> {
    pub id: Id,
    pub name: &'a str,
    pub added: u64,
}

/// Seals everything `r` gives as the vault file `dest`, replacing it when it exists: written to a
/// part beside it, flushed to disk, opened again and compared with what was read, and only then
/// put in place. If anything fails `dest` is as it was. Each write has a new key of its own.
pub(crate) fn write_file(
    dest: &Path,
    vkey: &[u8; KEY_LEN],
    label: &Label<'_>,
    r: &mut impl Read,
) -> Result<Front, String> {
    let part = part_beside(dest)?;
    let done = write_part(&part, vkey, label, r).and_then(|(front, sum)| {
        let mut back = Hashing::new(io::sink());
        open_to(&part, &front, &mut back)?;
        if back.done().as_ref() != sum.as_ref() {
            return Err("The check after encrypting failed, so nothing was kept.".into());
        }
        put_in_place(&part, dest)?;
        Ok(front)
    });
    if done.is_err() {
        let _ = fs::remove_file(&part);
    }
    done
}

fn part_beside(dest: &Path) -> Result<PathBuf, String> {
    let r: [u8; 8] = vault::random()?;
    Ok(dest.with_file_name(format!("{}.{PART}", hex(&r))))
}

fn write_part(
    part: &Path,
    vkey: &[u8; KEY_LEN],
    label: &Label<'_>,
    r: &mut impl Read,
) -> Result<(Front, digest::Digest), String> {
    let key: Key = Zeroizing::new(vault::random()?);
    let prefix: [u8; PREFIX_LEN] = vault::random()?;
    let head = front_bytes(vkey, label, &key, &prefix)?;
    let mut w = io::BufWriter::new(
        File::create(part).map_err(|e| format!("Could not write to the vault folder: {e}"))?,
    );
    w.write_all(&head)
        .map_err(|e| format!("Could not write to the vault folder: {e}"))?;
    let mut r = Hashing::new(r);
    let size = vault::seal_pieces(&key, &prefix, &piece_head(&label.id), &mut r, &mut w)?;
    w.into_inner()
        .map_err(|e| e.to_string())?
        .sync_all()
        .map_err(|e| e.to_string())?;
    let front = Front {
        id: label.id,
        key,
        prefix,
        name: label.name.to_string(),
        added: label.added,
        body: head.len() as u64,
        size,
    };
    Ok((front, r.done()))
}

/// The front of a file: what is readable by anyone (magic, ids), then its key and name, sealed.
fn front_bytes(
    vkey: &[u8; KEY_LEN],
    label: &Label<'_>,
    key: &Key,
    prefix: &[u8; PREFIX_LEN],
) -> Result<Vec<u8>, String> {
    let mut out = Vec::with_capacity(FIXED + 512);
    out.extend_from_slice(MAGIC);
    out.extend_from_slice(&vault_id(vkey));
    out.extend_from_slice(&label.id);
    out.extend_from_slice(prefix);
    let mut v = json!({ "key": vault::key_text(key), "name": label.name, "added": label.added });
    let plain = Zeroizing::new(serde_json::to_vec(&v).map_err(|e| e.to_string())?);
    if let Some(Value::String(s)) = v.get_mut("key") {
        s.zeroize();
    }
    let sealed = vault::seal_bytes(vkey, &out, &plain)?;
    let n = u32::try_from(sealed.len()).map_err(|_| "The name is too long.".to_string())?;
    if sealed.len() > FRONT_MAX {
        return Err("The name is too long.".into());
    }
    out.extend_from_slice(&n.to_be_bytes());
    out.extend_from_slice(&sealed);
    Ok(out)
}

/// Gives a file another name inside. Its pieces are copied as they are, so nothing is decrypted.
pub(crate) fn rename_inside(
    path: &Path,
    vkey: &[u8; KEY_LEN],
    front: &Front,
    name: &str,
) -> Result<Front, String> {
    let label = Label {
        id: front.id,
        name,
        added: front.added,
    };
    let head = front_bytes(vkey, &label, &front.key, &front.prefix)?;
    let part = part_beside(path)?;
    let copy = || -> io::Result<()> {
        let mut r = File::open(path)?;
        r.seek(SeekFrom::Start(front.body))?;
        let mut w = File::create(&part)?;
        w.write_all(&head)?;
        io::copy(&mut r, &mut w)?;
        w.sync_all()
    };
    let done = copy()
        .map_err(|e| format!("Could not rename it: {e}"))
        .and_then(|()| put_in_place(&part, path));
    if let Err(e) = done {
        let _ = fs::remove_file(&part);
        return Err(e);
    }
    Ok(Front {
        name: name.to_string(),
        body: head.len() as u64,
        ..front.clone()
    })
}

/// Renames `from` over `to`. On Windows a program that is just reading `to` (a cloud folder, a
/// virus scanner) makes that fail for a moment, so it is tried a few times.
pub(crate) fn put_in_place(from: &Path, to: &Path) -> Result<(), String> {
    const TRIES: u32 = 6;
    let mut last = None;
    for i in 0..TRIES {
        if i > 0 {
            std::thread::sleep(Duration::from_millis(60 * u64::from(i)));
        }
        match fs::rename(from, to) {
            Ok(()) => return Ok(()),
            Err(e) => last = Some(e),
        }
    }
    Err(format!(
        "Could not write to the vault folder: {}",
        last.map(|e| e.to_string()).unwrap_or_default()
    ))
}

// ---------------------------------------------------------------- the folder

/// The name a file gets in the folder: its own with `.hwvault` after it, or its id when names are
/// hidden; `(2)`, `(3)`… when that is taken. `mine` is the file itself, which does not count.
pub(crate) fn free_path(
    folder: &Path,
    name: &str,
    id: &Id,
    hidden: bool,
    mine: Option<&Path>,
) -> PathBuf {
    // room for " (999)" and the ending within the 255 characters a file name may have
    const ROOM: usize = 255 - 1 - EXT.len() - 6;
    let shown = if hidden {
        hex(id)
    } else {
        vault::clean_name(name)
    };
    let p = Path::new(&shown);
    let ext = p
        .extension()
        .map(|e| format!(".{}", e.to_string_lossy()))
        .unwrap_or_default();
    let stem = p
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    // counted in UTF-8 bytes, the strictest of the systems (macOS and Linux)
    let mut cut = stem.len().min(ROOM.saturating_sub(ext.len()));
    while !stem.is_char_boundary(cut) {
        cut -= 1;
    }
    let stem = &stem[..cut];
    let free = |p: &PathBuf| Some(p.as_path()) == mine || !p.exists();
    let first = folder.join(format!("{stem}{ext}.{EXT}"));
    if free(&first) {
        return first;
    }
    (2..1000)
        .map(|n| folder.join(format!("{stem} ({n}){ext}.{EXT}")))
        .find(free)
        // a thousand files of one name: the id is always free
        .unwrap_or_else(|| folder.join(format!("{}.{EXT}", hex(id))))
}

pub(crate) fn is_vault_file(p: &Path) -> bool {
    p.extension().is_some_and(|e| e.eq_ignore_ascii_case(EXT))
}

/// The `.hwvault` files in the folder and in folders inside it. Links are not followed.
pub(crate) fn files_in(folder: &Path) -> Vec<PathBuf> {
    let mut out = Vec::new();
    let mut stack = vec![(folder.to_path_buf(), 0)];
    while let Some((dir, depth)) = stack.pop() {
        for e in fs::read_dir(&dir).into_iter().flatten().flatten() {
            let Ok(t) = e.file_type() else { continue };
            let p = e.path();
            if t.is_dir() && depth + 1 < DEPTH {
                stack.push((p, depth + 1));
            } else if t.is_file() && is_vault_file(&p) {
                out.push(p);
                if out.len() >= MAX_FILES {
                    return out;
                }
            }
        }
    }
    out.sort();
    out
}

/// Removes parts left by a write that was stopped (older than an hour).
pub(crate) fn clean_parts(folder: &Path) {
    for e in fs::read_dir(folder).into_iter().flatten().flatten() {
        let p = e.path();
        let old = e
            .metadata()
            .and_then(|m| m.modified())
            .ok()
            .and_then(|t| SystemTime::now().duration_since(t).ok())
            .is_some_and(|d| d > PART_OLD);
        if p.extension().is_some_and(|x| x == PART) && old {
            let _ = fs::remove_file(p);
        }
    }
}

/// Where the vault goes for a folder the user chose: that folder when it already holds a vault or is
/// named like one, else a new "Helium Vault" inside it, so nothing is mixed into their own files.
pub(crate) fn folder_for(chosen: &Path) -> PathBuf {
    let named = chosen
        .file_name()
        .is_some_and(|n| n.eq_ignore_ascii_case(FOLDER_NAME));
    if named || chosen.join(HEADER_COPY).exists() {
        chosen.to_path_buf()
    } else {
        chosen.join(FOLDER_NAME)
    }
}

/// Moves a file to another folder, over another drive when it has to: copied, compared, then the
/// first one is removed.
pub(crate) fn move_file(from: &Path, to: &Path) -> Result<(), String> {
    if fs::rename(from, to).is_ok() {
        return Ok(());
    }
    let part = part_beside(to)?;
    let done = fs::copy(from, &part)
        .map_err(|e| format!("Could not copy it: {e}"))
        .and_then(|_| {
            if hash_file(from)? != hash_file(&part)? {
                return Err("The copy was not the same, so nothing was moved.".into());
            }
            put_in_place(&part, to)
        });
    if let Err(e) = done {
        let _ = fs::remove_file(&part);
        return Err(e);
    }
    fs::remove_file(from).map_err(|e| format!("It was copied, but not removed: {e}"))
}

// ---------------------------------------------------------------- what may be put in

/// What a file outside the vault is, for deciding whether its original may be deleted
#[derive(Debug, PartialEq, Clone, Copy)]
pub enum Origin {
    Ordinary,
    /// part of an installed program: it goes in, but the original stays, or the program breaks
    Program,
    /// Windows' or macOS' own, or Helium's: not taken at all
    System,
    /// already a vault file
    Vault,
}

/// The folders `origin_of` compares with
pub struct Roots {
    pub system: Vec<PathBuf>,
    pub programs: Vec<PathBuf>,
}
impl Roots {
    /// This computer's, with Helium's own data and program folders as system ones.
    pub fn here(data: &Path) -> Roots {
        let mut system = vec![data.to_path_buf()];
        if let Some(d) = std::env::current_exe()
            .ok()
            .and_then(|e| e.parent().map(Path::to_path_buf))
        {
            system.push(d);
        }
        let mut programs: Vec<PathBuf> = Vec::new();
        if cfg!(target_os = "windows") {
            let var = |n: &str| std::env::var_os(n).map(PathBuf::from);
            system.extend(var("SystemRoot"));
            programs.extend(
                [
                    "ProgramFiles",
                    "ProgramFiles(x86)",
                    "ProgramW6432",
                    "ProgramData",
                ]
                .iter()
                .filter_map(|n| var(n)),
            );
            programs.extend(var("LOCALAPPDATA").map(|d| d.join("Programs")));
        } else if cfg!(target_os = "macos") {
            system.extend(["/System", "/usr", "/bin", "/sbin", "/Library"].map(PathBuf::from));
            programs.push("/Applications".into());
        } else {
            system.extend(["/usr", "/bin", "/sbin", "/lib", "/etc", "/boot"].map(PathBuf::from));
            programs.push("/opt".into());
        }
        // links resolved on both sides, so another way of writing a path does not get past
        let real = |v: Vec<PathBuf>| {
            v.into_iter()
                .map(|p| fs::canonicalize(&p).unwrap_or(p))
                .collect()
        };
        Roots {
            system: real(system),
            programs: real(programs),
        }
    }
}

/// `p` is `root` or inside it, ignoring case where the system does
fn inside(p: &Path, root: &Path) -> bool {
    let norm = |x: &Path| {
        x.components()
            .map(|c| {
                let s = c.as_os_str().to_string_lossy().to_string();
                if cfg!(any(target_os = "windows", target_os = "macos")) {
                    s.to_lowercase()
                } else {
                    s
                }
            })
            .collect::<Vec<_>>()
    };
    let (p, r) = (norm(p), norm(root));
    !r.is_empty() && p.len() >= r.len() && p[..r.len()] == r[..]
}

pub fn origin_of(path: &Path, roots: &Roots) -> Origin {
    if is_vault_file(path) {
        return Origin::Vault;
    }
    let real = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    if roots.system.iter().any(|r| inside(&real, r)) {
        return Origin::System;
    }
    if roots.programs.iter().any(|r| inside(&real, r)) {
        return Origin::Program;
    }
    // a program with its libraries beside it is an installed one, wherever it is
    let code = ["exe", "dll", "sys", "app", "dylib", "so"];
    let ext = |p: &Path| {
        p.extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .unwrap_or_default()
    };
    if code.contains(&ext(&real).as_str()) {
        let libraries = real
            .parent()
            .and_then(|d| fs::read_dir(d).ok())
            .into_iter()
            .flatten()
            .flatten()
            .take(4000)
            .any(|e| {
                let p = e.path();
                p != real && ["dll", "dylib", "so"].contains(&ext(&p).as_str())
            });
        if libraries {
            return Origin::Program;
        }
    }
    Origin::Ordinary
}

/// What the page calls a file by: its id, or for a second copy of the same file (made in Explorer)
/// the id with a number after it.
pub(crate) fn free_handle(id: &Id, taken: &HashSet<String>) -> String {
    let base = hex(id);
    if !taken.contains(&base) {
        return base;
    }
    let mut n = 2;
    while taken.contains(&format!("{base}-{n}")) {
        n += 1;
    }
    format!("{base}-{n}")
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
        let r: [u8; 8] = vault::random().expect("random");
        let d = std::env::temp_dir().join(format!("hw-vaultdir-{tag}-{}", hex(&r)));
        fs::create_dir_all(&d).expect("dir");
        Tmp(d)
    }
    const K: [u8; KEY_LEN] = [7; KEY_LEN];
    const ID: Id = [9; ID_LEN];
    fn put(dest: &Path, body: &[u8]) -> Front {
        let label = Label {
            id: ID,
            name: "Notes.txt",
            added: 5,
        };
        write_file(dest, &K, &label, &mut &body[..]).expect("write")
    }
    fn get(path: &Path) -> Result<Vec<u8>, String> {
        let f = read_front(path, &K).map_err(|b| b.text())?;
        let mut out = Vec::new();
        let n = open_to(path, &f, &mut out)?;
        assert_eq!(n, f.size, "the size in the list is the real one");
        Ok(out)
    }

    #[test]
    fn a_file_carries_its_name_key_and_size_at_every_length() {
        let t = tmp("a");
        let p = t.0.join("Notes.txt.hwvault");
        for len in [0, 1, 15, vault::PIECE - 1, vault::PIECE, vault::PIECE + 1] {
            let body: Vec<u8> = (0..len).map(|i| (i * 31 % 251) as u8).collect();
            put(&p, &body);
            assert_eq!(get(&p).expect("get"), body, "{len}");
            let f = read_front(&p, &K).expect("front");
            assert_eq!((f.name.as_str(), f.added, f.id), ("Notes.txt", 5, ID));
        }
        assert_eq!(files_in(&t.0), vec![p], "no part is left behind");
    }

    #[test]
    fn nothing_of_the_file_or_its_name_can_be_read() {
        let t = tmp("n");
        let p = t.0.join("x.hwvault");
        put(&p, &b"the secret words ".repeat(400));
        let raw = fs::read(&p).expect("raw");
        let has = |w: &[u8]| raw.windows(w.len()).any(|x| x == w);
        assert!(!has(b"secret") && !has(b"Notes") && !has(&K));
    }

    #[test]
    fn any_changed_byte_is_noticed() {
        let t = tmp("c");
        let p = t.0.join("x.hwvault");
        put(&p, b"hello there");
        let good = fs::read(&p).expect("raw");
        for i in 0..good.len() {
            let mut bad = good.clone();
            bad[i] ^= 1;
            fs::write(&p, &bad).expect("w");
            assert!(get(&p).is_err(), "byte {i}");
        }
        for cut in [1, 16, 17, good.len() / 2, good.len() - 4] {
            fs::write(&p, &good[..good.len() - cut]).expect("w");
            assert!(get(&p).is_err(), "cut by {cut}");
        }
        let mut longer = good.clone();
        longer.push(0);
        fs::write(&p, longer).expect("w");
        assert!(get(&p).is_err());
        // a front part that claims to be huge is refused before anything is read
        let mut huge = good.clone();
        huge[FIXED - 4..FIXED].copy_from_slice(&u32::MAX.to_be_bytes());
        fs::write(&p, huge).expect("w");
        assert_eq!(read_front(&p, &K).err(), Some(Bad::Damaged));
        fs::write(&p, good).expect("w");
        assert_eq!(read_front(&p, &[8; KEY_LEN]).err(), Some(Bad::OtherVault));
    }

    #[test]
    fn a_failed_write_leaves_the_old_file() {
        struct Broken(usize);
        impl Read for Broken {
            fn read(&mut self, b: &mut [u8]) -> io::Result<usize> {
                if self.0 == 0 {
                    return Err(io::Error::other("the drive went away"));
                }
                self.0 -= 1;
                b[0] = 1;
                Ok(1)
            }
        }
        let t = tmp("f");
        let p = t.0.join("x.hwvault");
        put(&p, b"first");
        let label = Label {
            id: ID,
            name: "Notes.txt",
            added: 5,
        };
        assert!(write_file(&p, &K, &label, &mut Broken(50)).is_err());
        assert_eq!(get(&p).expect("still there"), b"first");
        assert_eq!(fs::read_dir(&t.0).expect("dir").count(), 1, "no part left");
    }

    #[test]
    fn renaming_inside_keeps_the_contents() {
        let t = tmp("r");
        let p = t.0.join("x.hwvault");
        let f = put(&p, b"words");
        let g = rename_inside(&p, &K, &f, "A much longer name.md").expect("rename");
        assert_eq!(g.name, "A much longer name.md");
        assert_eq!(get(&p).expect("get"), b"words");
        assert_eq!(read_front(&p, &K).expect("f").name, "A much longer name.md");
    }

    #[test]
    fn the_name_follows_the_folder_but_never_the_ending() {
        let n = |outer: &str, inner: &str| shown_name(Path::new(outer), inner);
        assert_eq!(n("a/Plan.txt.hwvault", "Notes.txt"), "Plan.txt");
        assert_eq!(n("a/Plan.TXT.hwvault", "Notes.txt"), "Plan.TXT");
        assert_eq!(n("a/photo.exe.hwvault", "photo.png"), "photo.png");
        assert_eq!(n("a/photo.hwvault", "photo.png"), "photo.png");
        assert_eq!(n("a/09090909090909090909090909090909.hwvault", "b"), "b");
        assert_eq!(n(".hwvault", "b.txt"), "b.txt");
        assert_eq!(n("é.hwvault", "è"), "é");
    }

    #[test]
    fn names_in_the_folder_are_free_safe_and_short_enough() {
        let t = tmp("p");
        let name = |p: &Path| p.file_name().expect("n").to_string_lossy().to_string();
        let a = free_path(&t.0, "a/b:c.txt", &ID, false, None);
        assert_eq!(name(&a), "a_b_c.txt.hwvault");
        fs::write(&a, b"").expect("w");
        let b = free_path(&t.0, "a/b:c.txt", &ID, false, None);
        assert_eq!(name(&b), "a_b_c (2).txt.hwvault");
        assert_eq!(free_path(&t.0, "a/b:c.txt", &ID, false, Some(&a)), a);
        assert_eq!(
            name(&free_path(&t.0, "x", &ID, true, None)),
            format!("{}.hwvault", "09".repeat(16))
        );
        let long = free_path(&t.0, &format!("{}.txt", "é".repeat(250)), &ID, false, None);
        assert!(name(&long).len() <= 255 && name(&long).ends_with(".txt.hwvault"));
        fs::write(&long, b"").expect("the system takes it");
    }

    #[test]
    fn the_folder_is_listed_with_folders_inside_and_old_parts_go() {
        let t = tmp("d");
        fs::create_dir_all(t.0.join("In/Side")).expect("d");
        for f in ["a.txt.hwvault", "In/Side/b.HWVAULT", "mine.docx"] {
            fs::write(t.0.join(f), b"x").expect("w");
        }
        assert_eq!(files_in(&t.0).len(), 2);
        let young = t.0.join(format!("ab.{PART}"));
        fs::write(&young, b"x").expect("w");
        clean_parts(&t.0);
        assert!(young.exists(), "another Helium may be writing it");
        assert!(t.0.join("mine.docx").exists());
    }

    #[test]
    fn where_the_vault_goes() {
        let t = tmp("w");
        assert_eq!(folder_for(&t.0), t.0.join(FOLDER_NAME));
        let own = t.0.join("helium vault");
        assert_eq!(folder_for(&own), own);
        fs::write(t.0.join(HEADER_COPY), b"{}").expect("w");
        assert_eq!(folder_for(&t.0), t.0, "it already holds one");
    }

    #[test]
    fn programs_and_system_files_are_told_apart() {
        let t = tmp("o");
        let dir = |n: &str| {
            let d = t.0.join(n);
            fs::create_dir_all(&d).expect("d");
            d
        };
        let (win, prog, game, dl) = (dir("Win"), dir("Prog"), dir("Game"), dir("Downloads"));
        let file = |d: &Path, n: &str| {
            let p = d.join(n);
            fs::write(&p, b"x").expect("w");
            p
        };
        let real = |p: &Path| fs::canonicalize(p).expect("real");
        let roots = Roots {
            system: vec![real(&win)],
            programs: vec![real(&prog)],
        };
        let of = |p: &Path| origin_of(p, &roots);
        assert_eq!(of(&file(&win, "notepad.exe")), Origin::System);
        assert_eq!(
            of(&win.join("..").join("Win").join("notepad.exe")),
            Origin::System
        );
        assert_eq!(of(&file(&prog, "readme.txt")), Origin::Program);
        let exe = file(&game, "game.exe");
        assert_eq!(of(&exe), Origin::Ordinary, "alone");
        file(&game, "engine.dll");
        assert_eq!(of(&exe), Origin::Program, "with its library");
        assert_eq!(of(&file(&game, "save.txt")), Origin::Ordinary);
        assert_eq!(of(&file(&dl, "setup.exe")), Origin::Ordinary);
        assert_eq!(of(&file(&dl, "a.txt.hwvault")), Origin::Vault);
        // a folder whose name only starts the same is another folder
        assert!(!inside(Path::new("/Windows2/a"), Path::new("/Windows")));
    }

    #[test]
    fn two_copies_of_one_file_get_two_handles() {
        let mut taken = HashSet::new();
        let base = hex(&ID);
        for want in [base.clone(), format!("{base}-2"), format!("{base}-3")] {
            let h = free_handle(&ID, &taken);
            assert_eq!(h, want);
            taken.insert(h);
        }
    }
}
