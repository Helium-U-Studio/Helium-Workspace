//! The vault's storage before 3.4 (`vault/<id>.hwv` files with an encrypted list in `vault.json`):
//! read once, to move it into the visible folder (vaultdir.rs). Nothing here writes that format.
//!
//! The move is safe to stop at any point and safe to run again: every file is written, read back
//! and compared in the new folder before the header changes, and the old files are only set aside,
//! never deleted, until the user says so.

use crate::vault::{self, Key, KEY_LEN, NAME_FALLBACK, PIECE, PREFIX_LEN, TAG};
use crate::vaultdir::{self, Id, Label, ID_LEN};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use zeroize::{Zeroize, Zeroizing};

const FILE_MAGIC: &[u8; 4] = b"HWV1";
const AAD_INDEX: &[u8] = b"helium-vault v1 index";
/// where the old files wait, inside the vault's folder in the app's data
const KEPT: &str = "before-3.4";
const OLD_EXT: &str = "hwv";

struct Old {
    id: String,
    name: String,
    size: u64,
    added: u64,
    key: Key,
}

pub(crate) fn kept(vdir: &Path) -> PathBuf {
    vdir.join(KEPT)
}
fn old_files(vdir: &Path) -> Vec<PathBuf> {
    fs::read_dir(vdir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|e| e == OLD_EXT))
        .collect()
}
/// Puts old files that are still beside the new header into the kept folder. Called after the
/// header says 3.4, so a stop between the two is finished at the next unlock.
pub(crate) fn set_aside(vdir: &Path) {
    let files = old_files(vdir);
    if files.is_empty() || fs::create_dir_all(kept(vdir)).is_err() {
        return;
    }
    for p in files {
        if let Some(n) = p.file_name() {
            let _ = fs::rename(&p, kept(vdir).join(n));
        }
    }
}

fn read_list(key: &[u8; KEY_LEN], header: &Value) -> Result<Vec<Old>, String> {
    let blob = header
        .get("index")
        .ok_or("The vault file is damaged (list).")?;
    let plain = vault::open_blob(key, AAD_INDEX, blob)?
        .ok_or("The vault's list is damaged or was changed.")?;
    let mut v: Value =
        serde_json::from_slice(&plain).map_err(|_| "The vault's list is damaged.".to_string())?;
    let mut out = Vec::new();
    for f in v
        .get_mut("files")
        .and_then(Value::as_array_mut)
        .into_iter()
        .flatten()
    {
        let text = |k: &str| f.get(k).and_then(Value::as_str).unwrap_or("").to_string();
        let num = |k: &str| f.get(k).and_then(Value::as_u64).unwrap_or(0);
        let id = text("id");
        let safe = !id.is_empty() && id.chars().all(|c| c.is_ascii_hexdigit());
        let key = f.get("key").and_then(Value::as_str).and_then(vault::key_of);
        if let (true, Some(key)) = (safe, key) {
            out.push(Old {
                name: vault::clean_name(&text("name")),
                size: num("size"),
                added: num("added"),
                id,
                key,
            });
        }
        if let Some(Value::String(s)) = f.get_mut("key") {
            s.zeroize();
        }
    }
    Ok(out)
}

/// The id of 16 bytes written in an old file's name
fn id_bytes(hex: &str) -> Option<Id> {
    if hex.len() != ID_LEN * 2 {
        return None;
    }
    let mut id = [0u8; ID_LEN];
    for (i, b) in id.iter_mut().enumerate() {
        *b = u8::from_str_radix(hex.get(2 * i..2 * i + 2)?, 16).ok()?;
    }
    Some(id)
}

/// Reads an old file decrypted, a piece at a time.
struct OldReader {
    f: File,
    key: Key,
    prefix: [u8; PREFIX_LEN],
    head: Vec<u8>,
    n: u32,
    buf: Zeroizing<Vec<u8>>,
    at: usize,
    len: usize,
    ended: bool,
    /// the old file itself was the trouble, not the new place
    failed: bool,
}
impl OldReader {
    fn open(path: &Path, e: &Old) -> Option<OldReader> {
        let mut f = File::open(path).ok()?;
        let mut head = [0u8; 4 + PREFIX_LEN];
        f.read_exact(&mut head).ok()?;
        if &head[..4] != FILE_MAGIC {
            return None;
        }
        let mut prefix = [0u8; PREFIX_LEN];
        prefix.copy_from_slice(&head[4..]);
        Some(OldReader {
            f,
            key: e.key.clone(),
            prefix,
            head: [b"helium-vault-file".as_slice(), e.id.as_bytes()].concat(),
            n: 0,
            buf: Zeroizing::new(vec![0; PIECE + TAG]),
            at: 0,
            len: 0,
            ended: false,
            failed: false,
        })
    }
    fn next_piece(&mut self) -> io::Result<()> {
        let got = vault::read_full(&mut self.f, &mut self.buf)?;
        self.ended = got < PIECE + TAG;
        let plain = vault::open_piece(
            &self.key,
            &self.prefix,
            &self.head,
            self.n,
            self.ended,
            &mut self.buf[..got],
        )
        .map_err(io::Error::other)?;
        self.len = plain.len();
        self.at = 0;
        self.n += 1;
        Ok(())
    }
}
impl Read for OldReader {
    fn read(&mut self, out: &mut [u8]) -> io::Result<usize> {
        while self.at == self.len {
            if self.ended {
                return Ok(0);
            }
            if let Err(e) = self.next_piece() {
                self.failed = true;
                return Err(e);
            }
        }
        let n = out.len().min(self.len - self.at);
        out[..n].copy_from_slice(&self.buf[self.at..self.at + n]);
        self.at += n;
        Ok(n)
    }
}

/// Writes every file of the old vault into `folder` in the 3.4 form, and a copy of the old header
/// beside the old files. A file that is missing or damaged is reported and skipped; trouble with
/// the new folder (full, not writable) stops the move, and the old vault is as it was.
/// Returns `{ count, failed: [{ name, error }] }`.
pub(crate) fn move_over(
    vdir: &Path,
    folder: &Path,
    key: &Key,
    header: &Value,
) -> Result<Value, String> {
    let list = read_list(key, header)?;
    let id = vaultdir::hex(&vaultdir::vault_id(key));
    if vault::holds(folder, &id) == Some(false) {
        return Err("That folder holds another vault. Choose a different one.".into());
    }
    fs::create_dir_all(folder).map_err(|e| format!("Could not make the vault folder: {e}"))?;
    // what an earlier, stopped move already wrote
    let mut there: HashMap<Id, PathBuf> = vaultdir::files_in(folder)
        .into_iter()
        .filter_map(|p| {
            let f = vaultdir::read_front(&p, key).ok()?;
            vaultdir::open_to(&p, &f, &mut io::sink()).ok()?;
            Some((f.id, p))
        })
        .collect();
    let mut count = 0;
    let mut failed = Vec::new();
    for e in &list {
        let fid = id_bytes(&e.id).map_or_else(vault::random, Ok)?;
        if there.remove(&fid).is_some() {
            count += 1;
            continue;
        }
        let Some(mut r) = OldReader::open(&vdir.join(format!("{}.{OLD_EXT}", e.id)), e) else {
            failed.push(json!({ "name": e.name, "error": "Its file was missing or damaged." }));
            continue;
        };
        let name = if e.name.is_empty() {
            NAME_FALLBACK
        } else {
            &e.name
        };
        let label = Label {
            id: fid,
            name,
            added: e.added,
        };
        let to = vaultdir::free_path(folder, name, &fid, false, None);
        match vaultdir::write_file(&to, key, &label, &mut r) {
            Ok(f) if f.size == e.size => count += 1,
            Ok(_) => {
                let _ = fs::remove_file(&to);
                failed.push(json!({ "name": e.name, "error": "Its file was damaged." }));
            }
            Err(_) if r.failed => {
                failed.push(json!({ "name": e.name, "error": "Its file was damaged." }));
            }
            Err(err) => {
                return Err(format!(
                "The vault could not be moved to {}: {err} Your files are still where they were.",
                folder.to_string_lossy()
            ))
            }
        }
    }
    // the old header goes with the old files: together they are a whole vault of 3.3
    let keep = kept(vdir);
    fs::create_dir_all(&keep)
        .and_then(|()| fs::copy(vault::header_path(vdir), keep.join("vault.json")))
        .map_err(|e| format!("Could not keep a copy of the old vault: {e}"))?;
    Ok(json!({ "count": count, "failed": failed }))
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    /// Writes a vault the way 3.3 did, with the list and files given.
    pub(crate) fn make_v1(
        vdir: &Path,
        key: &Key,
        wraps: (Value, Value),
        files: &[(&str, Vec<u8>)],
    ) -> Vec<PathBuf> {
        fs::create_dir_all(vdir).expect("dir");
        let mut list = Vec::new();
        let mut paths = Vec::new();
        for (i, (name, body)) in files.iter().enumerate() {
            let idb: Id = vault::random().expect("r");
            let id = vaultdir::hex(&idb);
            let fkey: Key = Zeroizing::new(vault::random().expect("r"));
            let prefix: [u8; PREFIX_LEN] = vault::random().expect("r");
            let mut out = FILE_MAGIC.to_vec();
            out.extend_from_slice(&prefix);
            let head = [b"helium-vault-file".as_slice(), id.as_bytes()].concat();
            vault::seal_pieces(&fkey, &prefix, &head, &mut body.as_slice(), &mut out)
                .expect("seal");
            let p = vdir.join(format!("{id}.hwv"));
            fs::write(&p, out).expect("w");
            paths.push(p);
            list.push(
                json!({ "id": id, "name": name, "size": body.len(), "kind": "x",
                "added": 1000 + i, "key": vault::key_text(&fkey) }),
            );
        }
        let plain = serde_json::to_vec(&json!({ "files": list })).expect("j");
        let index = vault::seal_blob(key, AAD_INDEX, &plain).expect("seal");
        let header = json!({ "format": "helium-vault", "version": 1, "kdf": wraps.0["kdf"],
            "pass": wraps.0, "recovery": wraps.1, "index": index });
        fs::write(
            vault::header_path(vdir),
            serde_json::to_vec(&header).expect("j"),
        )
        .expect("w");
        paths
    }
}
