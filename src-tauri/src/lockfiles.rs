//! 2.9 item 22: Library files, pictures, videos and music sealed with the workspace key.
//!
//! While the workspace lock is on, every file in `library/`, `media/`, `music/` and `doc-media/` is kept as
//!
//! ```text
//! HWENC2\n | prefix (8 random bytes) | pieces
//! ```
//!
//! where the pieces are the vault's (vault.rs): 1 MiB of plain bytes each, AES-256-GCM with the
//! workspace key, a nonce made of the prefix and the piece number, and the piece number and a
//! "last piece" flag in the additional data, so a piece cannot be changed, swapped, dropped or cut
//! short without failing. A video can seek because one piece opens on its own: `read_range` opens
//! only the pieces a range touches. The page reads these files through the `heliumfile:` scheme
//! (main.rs), which serves the main window only.
//!
//! A file without the header is plain: an interrupted "seal everything" leaves a mix that still
//! reads, and the next run finishes it. A file sealed whole in the older format (`HWENC1`,
//! lock.rs, as 2.7 wrote media from share files) still reads: it is opened in memory.

use crate::boxes;
use crate::lock;
use crate::vault::{self, PIECE, TAG};
use std::fs::{self, File};
use std::io::{self, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use zeroize::Zeroizing;

pub const MAGIC: &[u8] = b"HWENC2\n";
/// A file of a lock of its own (boxes.rs, 3.8): this, the 16 letters of the lock's id, then the prefix and the same
/// pieces, sealed with that lock's key instead of the workspace's.
pub const BOX_MAGIC: &[u8] = b"HWBOX1\n";
const PREFIX_LEN: usize = vault::PREFIX_LEN;
const HEAD: &[u8] = b"helium-lock v1 piece";
const BOX_HEAD: &[u8] = b"helium-box v1 piece";
/// The folders whose files are sealed.
pub const FOLDERS: [&str; 4] = ["library", "media", "music", crate::docmedia::FOLDER];
const DAMAGED: &str = "This file is damaged or was changed, so it was not opened.";

/// Which key a file is sealed with.
enum With {
    Workspace,
    Box(String),
}
impl With {
    fn key(&self) -> Result<lock::KeyCopy, String> {
        match self {
            With::Workspace => lock::key_copy().ok_or_else(|| "Helium is locked.".into()),
            With::Box(id) => boxes::key(id).ok_or_else(|| boxes::LOCKED.into()),
        }
    }
    fn head(&self) -> &'static [u8] {
        match self {
            With::Workspace => HEAD,
            With::Box(_) => BOX_HEAD,
        }
    }
    /// What the file starts with, before the prefix.
    fn start(&self) -> Vec<u8> {
        match self {
            With::Workspace => MAGIC.to_vec(),
            With::Box(id) => [BOX_MAGIC, id.as_bytes()].concat(),
        }
    }
}
/// How a file starts: None for a plain one.
fn sealed_with(path: &Path) -> Option<With> {
    let mut b = Vec::with_capacity(BOX_MAGIC.len() + boxes::ID_LEN);
    File::open(path)
        .and_then(|f| {
            f.take((BOX_MAGIC.len() + boxes::ID_LEN) as u64)
                .read_to_end(&mut b)
        })
        .ok()?;
    if b.starts_with(MAGIC) {
        return Some(With::Workspace);
    }
    let id = std::str::from_utf8(b.strip_prefix(BOX_MAGIC)?).ok()?;
    boxes::is_id(id).then(|| With::Box(id.to_string()))
}
/// Whether a file starts with a sealed header, the workspace's or a lock's.
pub fn is_sealed(path: &Path) -> bool {
    sealed_with(path).is_some()
}
/// The lock a file belongs to.
pub fn box_of(path: &Path) -> Option<String> {
    match sealed_with(path)? {
        With::Box(id) => Some(id),
        With::Workspace => None,
    }
}

/// Pieces and plain length of a sealed file whose body (after the header) is `body` bytes.
fn layout(body: u64) -> (u64, u64) {
    let whole = (PIECE + TAG) as u64;
    let pieces = body.div_ceil(whole).max(1);
    (pieces, body.saturating_sub(pieces * TAG as u64))
}

/// A sealed file opened for reading pieces.
pub struct Sealed {
    f: File,
    prefix: [u8; PREFIX_LEN],
    pieces: u64,
    pub len: u64,
    key: lock::KeyCopy,
    body_at: u64,
    head: &'static [u8],
}

impl Sealed {
    pub fn open(path: &Path) -> Result<Sealed, String> {
        let with = sealed_with(path).ok_or(DAMAGED)?;
        let key = with.key()?;
        let mut f = File::open(path).map_err(|e| format!("Could not open the file: {e}"))?;
        let start = with.start().len() as u64;
        f.seek(SeekFrom::Start(start)).map_err(|e| e.to_string())?;
        let mut prefix = [0u8; PREFIX_LEN];
        f.read_exact(&mut prefix).map_err(|_| DAMAGED.to_string())?;
        let body_at = start + PREFIX_LEN as u64;
        let size = f.metadata().map_err(|e| e.to_string())?.len();
        let (pieces, len) = layout(size.saturating_sub(body_at));
        Ok(Sealed {
            f,
            prefix,
            pieces,
            len,
            key,
            body_at,
            head: with.head(),
        })
    }
    /// The plain bytes of piece `n`.
    pub fn piece(&mut self, n: u64) -> Result<Zeroizing<Vec<u8>>, String> {
        if n >= self.pieces {
            return Err(DAMAGED.into());
        }
        let whole = (PIECE + TAG) as u64;
        let at = self.body_at + n * whole;
        let size = self.f.metadata().map_err(|e| e.to_string())?.len();
        let len = (size - at).min(whole) as usize;
        let last = n + 1 == self.pieces;
        if len < TAG || (!last && len != PIECE + TAG) {
            return Err(DAMAGED.into());
        }
        let mut buf = Zeroizing::new(vec![0u8; len]);
        self.f
            .seek(SeekFrom::Start(at))
            .map_err(|e| e.to_string())?;
        self.f
            .read_exact(&mut buf)
            .map_err(|_| DAMAGED.to_string())?;
        let n32 = u32::try_from(n).map_err(|_| DAMAGED.to_string())?;
        let plain = vault::open_piece(&self.key, &self.prefix, self.head, n32, last, &mut buf)
            .map_err(|_| DAMAGED.to_string())?;
        Ok(Zeroizing::new(plain.to_vec()))
    }
    /// Bytes `start..end` (end exclusive) of the plain file.
    pub fn range(&mut self, start: u64, end: u64) -> Result<Vec<u8>, String> {
        let end = end.min(self.len);
        if start >= end {
            return Ok(Vec::new());
        }
        let p = PIECE as u64;
        let mut out = Vec::with_capacity((end - start) as usize);
        for n in (start / p)..=((end - 1) / p) {
            let piece = self.piece(n)?;
            let from = if n == start / p {
                (start % p) as usize
            } else {
                0
            };
            let to = if n == (end - 1) / p {
                ((end - 1) % p) as usize + 1
            } else {
                piece.len()
            };
            out.extend_from_slice(&piece[from..to.min(piece.len())]);
        }
        Ok(out)
    }
}

/// A file sealed whole in the older format (lock.rs `HWENC1`).
fn is_whole_sealed(path: &Path) -> bool {
    let mut b = [0u8; 8];
    File::open(path)
        .and_then(|mut f| f.read(&mut b))
        .map(|n| lock::is_sealed_bytes(&b[..n]))
        .unwrap_or(false)
}
fn read_whole(path: &Path) -> Result<Zeroizing<Vec<u8>>, String> {
    lock::open_bytes(&fs::read(path).map_err(|e| format!("Could not read the file: {e}"))?)
}

/// Reads a whole file, sealed or plain.
pub fn read(path: &Path) -> Result<Zeroizing<Vec<u8>>, String> {
    if is_whole_sealed(path) {
        return read_whole(path);
    }
    if !is_sealed(path) {
        return fs::read(path)
            .map(Zeroizing::new)
            .map_err(|e| format!("Could not read the file: {e}"));
    }
    let mut s = Sealed::open(path)?;
    let len = s.len;
    s.range(0, len).map(Zeroizing::new)
}
/// The plain length of a file, sealed or plain.
pub fn plain_len(path: &Path) -> Result<u64, String> {
    if is_whole_sealed(path) {
        return Ok(read_whole(path)?.len() as u64);
    }
    if is_sealed(path) {
        Ok(Sealed::open(path)?.len)
    } else {
        fs::metadata(path)
            .map(|m| m.len())
            .map_err(|e| e.to_string())
    }
}
/// Bytes `start..end` of a file, sealed or plain (what the `heliumfile:` scheme serves).
pub fn read_range(path: &Path, start: u64, end: u64) -> Result<(Vec<u8>, u64), String> {
    if is_whole_sealed(path) {
        let all = read_whole(path)?;
        let len = all.len() as u64;
        let (a, b) = (start.min(len) as usize, end.min(len) as usize);
        return Ok((all[a..b.max(a)].to_vec(), len));
    }
    if is_sealed(path) {
        let mut s = Sealed::open(path)?;
        let len = s.len;
        return Ok((s.range(start, end)?, len));
    }
    let mut f = File::open(path).map_err(|e| format!("Could not open the file: {e}"))?;
    let len = f.metadata().map_err(|e| e.to_string())?.len();
    let end = end.min(len);
    let mut out = vec![0u8; end.saturating_sub(start) as usize];
    f.seek(SeekFrom::Start(start)).map_err(|e| e.to_string())?;
    f.read_exact(&mut out).map_err(|e| e.to_string())?;
    Ok((out, len))
}

fn temp_beside(path: &Path) -> PathBuf {
    let mut name = path
        .file_name()
        .map(|n| n.to_os_string())
        .unwrap_or_default();
    name.push(".sealing");
    path.with_file_name(name)
}

/// Seals everything `r` gives into `path` (atomically: a temporary file, then a rename).
fn seal_to(path: &Path, r: &mut impl Read, with: &With) -> Result<u64, String> {
    let key = with.key()?;
    let prefix: [u8; PREFIX_LEN] = vault::random()?;
    let tmp = temp_beside(path);
    let result = (|| {
        let mut w =
            io::BufWriter::new(File::create(&tmp).map_err(|e| format!("Could not write: {e}"))?);
        w.write_all(&with.start())
            .and_then(|_| w.write_all(&prefix))
            .map_err(|e| e.to_string())?;
        let n = vault::seal_pieces(&key, &prefix, with.head(), r, &mut w)?;
        let f = w.into_inner().map_err(|e| e.to_string())?;
        f.sync_all().map_err(|e| e.to_string())?;
        Ok(n)
    })();
    match result {
        Ok(n) => fs::rename(&tmp, path).map(|_| n).map_err(|e| e.to_string()),
        Err(e) => {
            let _ = fs::remove_file(&tmp);
            Err(e)
        }
    }
}

/// Writes a file into one of the sealed folders: sealed when the lock is on, plain otherwise.
/// A file that belongs to a lock stays sealed with that lock's key.
pub fn write(path: &Path, bytes: &[u8]) -> Result<(), String> {
    match target(path) {
        Some(with) => seal_to(path, &mut &bytes[..], &with).map(|_| ()),
        None => vault::write_atomic(path, bytes).map_err(|e| e.to_string()),
    }
}
/// Writes a copy kept beside `path` (the file as it came, before Helium changed it): sealed as `path` is.
pub fn write_beside(path: &Path, copy: &Path, bytes: &[u8]) -> Result<(), String> {
    match target(path) {
        Some(with) => seal_to(copy, &mut &bytes[..], &with).map(|_| ()),
        None => vault::write_atomic(copy, bytes).map_err(|e| e.to_string()),
    }
}
/// What a file written to `path` is to be sealed with; None for not at all.
fn target(path: &Path) -> Option<With> {
    match box_of(path) {
        Some(id) => Some(With::Box(id)),
        None => lock::enabled().then_some(With::Workspace),
    }
}
/// Copies a file in (an import, a download): sealed while it is copied when the lock is on.
pub fn copy_in(src: &Path, dst: &Path) -> Result<u64, String> {
    match target(dst) {
        Some(with) => {
            let mut f = File::open(src).map_err(|e| format!("Could not read the file: {e}"))?;
            seal_to(dst, &mut f, &with)
        }
        None => fs::copy(src, dst).map_err(|e| e.to_string()),
    }
}
/// Seals `from`, however it is kept now, into `to` with the key of the open lock `id`. `from` stays.
pub fn seal_into_box(from: &Path, to: &Path, id: &str) -> Result<(), String> {
    let mut r = Reader::open(from)?;
    seal_to(to, &mut r, &With::Box(id.to_string())).map(|_| ())
}
/// Writes a file of an open lock to `to` as the rest of Helium's files are kept: sealed with the workspace key when
/// the workspace lock is on, else plain. `to` may be the same file.
pub fn free_from_box(from: &Path, to: &Path) -> Result<(), String> {
    let mut r = Reader::open(from)?;
    if lock::enabled() {
        return seal_to(to, &mut r, &With::Workspace).map(|_| ());
    }
    let tmp = temp_beside(to);
    let done = File::create(&tmp).and_then(|mut w| {
        io::copy(&mut r, &mut w)?;
        w.sync_all()
    });
    drop(r); // Windows does not replace a file that is still open
    done.and_then(|()| fs::rename(&tmp, to)).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("Could not write the file: {e}")
    })
}
/// Seals one plain file in place (turning the lock on). A sealed one is left as it is.
pub fn seal_in_place(path: &Path) -> Result<bool, String> {
    if is_sealed(path) {
        return Ok(false);
    }
    if is_whole_sealed(path) {
        // the older whole-file format: opened in memory and sealed again in pieces
        let plain = read_whole(path)?;
        return seal_to(path, &mut &plain[..], &With::Workspace).map(|_| true);
    }
    let mut f = File::open(path).map_err(|e| format!("Could not read the file: {e}"))?;
    seal_to(path, &mut f, &With::Workspace).map(|_| true)
}
/// Opens one sealed file in place (turning the lock off). A plain one is left as it is.
pub fn open_in_place(path: &Path) -> Result<bool, String> {
    if is_whole_sealed(path) {
        let plain = read_whole(path)?;
        return vault::write_atomic(path, &plain)
            .map(|_| true)
            .map_err(|e| e.to_string());
    }
    // one with a lock of its own stays locked, whatever happens to the workspace's
    if !matches!(sealed_with(path), Some(With::Workspace)) {
        return Ok(false);
    }
    let mut s = Sealed::open(path)?;
    let tmp = temp_beside(path);
    let result = (|| {
        let mut w =
            io::BufWriter::new(File::create(&tmp).map_err(|e| format!("Could not write: {e}"))?);
        for n in 0..s.pieces {
            w.write_all(&s.piece(n)?).map_err(|e| e.to_string())?;
        }
        let f = w.into_inner().map_err(|e| e.to_string())?;
        f.sync_all().map_err(|e| e.to_string())
    })();
    match result {
        Ok(()) => fs::rename(&tmp, path)
            .map(|_| true)
            .map_err(|e| e.to_string()),
        Err(e) => {
            let _ = fs::remove_file(&tmp);
            Err(e)
        }
    }
}

/// Every file in the sealed folders (not the Library's `.text` folder, which lock.rs seals with
/// the data file's format, and not temporary files). Page pictures set aside by docmedia.rs count
/// too: they must be sealed with the lock on, and readable again with it off.
pub fn all_files(data_dir: &Path) -> Vec<PathBuf> {
    let mut out = Vec::new();
    let mut folders: Vec<PathBuf> = FOLDERS.iter().map(|f| data_dir.join(f)).collect();
    folders.push(
        data_dir
            .join(crate::docmedia::FOLDER)
            .join(crate::docmedia::UNUSED),
    );
    for folder in folders {
        let Ok(rd) = fs::read_dir(folder) else {
            continue;
        };
        for e in rd.flatten() {
            let p = e.path();
            let name = e.file_name().to_string_lossy().to_string();
            if p.is_file() && !name.starts_with('.') && !name.ends_with(".sealing") {
                out.push(p);
            }
        }
    }
    out.sort();
    out
}

/// A sealed or plain file read in order and with seeks, for the music thread's decoder.
pub struct Reader {
    inner: ReaderKind,
    pos: u64,
    len: u64,
    cache: Option<(u64, Zeroizing<Vec<u8>>)>,
}
enum ReaderKind {
    Plain(File),
    Sealed(Sealed),
    Memory(io::Cursor<Zeroizing<Vec<u8>>>),
}
impl Reader {
    pub fn open(path: &Path) -> Result<Reader, String> {
        if is_whole_sealed(path) {
            let all = read_whole(path)?;
            let len = all.len() as u64;
            return Ok(Reader {
                inner: ReaderKind::Memory(io::Cursor::new(all)),
                pos: 0,
                len,
                cache: None,
            });
        }
        if is_sealed(path) {
            let s = Sealed::open(path)?;
            let len = s.len;
            Ok(Reader {
                inner: ReaderKind::Sealed(s),
                pos: 0,
                len,
                cache: None,
            })
        } else {
            let f = File::open(path).map_err(|e| e.to_string())?;
            let len = f.metadata().map_err(|e| e.to_string())?.len();
            Ok(Reader {
                inner: ReaderKind::Plain(f),
                pos: 0,
                len,
                cache: None,
            })
        }
    }
}
impl Read for Reader {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        match &mut self.inner {
            ReaderKind::Memory(c) => {
                c.set_position(self.pos);
                let n = c.read(buf)?;
                self.pos += n as u64;
                Ok(n)
            }
            ReaderKind::Plain(f) => {
                f.seek(SeekFrom::Start(self.pos))?;
                let n = f.read(buf)?;
                self.pos += n as u64;
                Ok(n)
            }
            ReaderKind::Sealed(s) => {
                if self.pos >= self.len || buf.is_empty() {
                    return Ok(0);
                }
                let p = PIECE as u64;
                let n = self.pos / p;
                if self.cache.as_ref().map(|c| c.0) != Some(n) {
                    let piece = s.piece(n).map_err(io::Error::other)?;
                    self.cache = Some((n, piece));
                }
                let piece = &self
                    .cache
                    .as_ref()
                    .map(|c| &c.1)
                    .ok_or_else(|| io::Error::other(DAMAGED))?;
                let from = (self.pos % p) as usize;
                let k = (piece.len() - from).min(buf.len());
                buf[..k].copy_from_slice(&piece[from..from + k]);
                self.pos += k as u64;
                Ok(k)
            }
        }
    }
}
impl Seek for Reader {
    fn seek(&mut self, to: SeekFrom) -> io::Result<u64> {
        let next = match to {
            SeekFrom::Start(n) => n as i128,
            SeekFrom::End(d) => self.len as i128 + d as i128,
            SeekFrom::Current(d) => self.pos as i128 + d as i128,
        };
        if next < 0 {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "seek before the start",
            ));
        }
        self.pos = next as u64;
        Ok(self.pos)
    }
}

/// A plain copy of a sealed file in the vault's private temporary folder (vault::open_dir,
/// emptied when Helium starts and quits), for another program to open.
pub fn plain_copy(path: &Path) -> Result<PathBuf, String> {
    let dir = vault::open_dir();
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "file".into());
    let out = dir.join(name);
    let mut r = Reader::open(path)?;
    let mut w = File::create(&out).map_err(|e| e.to_string())?;
    io::copy(&mut r, &mut w).map_err(|e| e.to_string())?;
    Ok(out)
}

// ------------------------------------------------------------------ the heliumfile: scheme
// The page reads Library files, pictures, videos and music through `heliumfile:` (main.rs
// registers it, for the main window only), sealed or plain, with HTTP ranges so a video seeks
// without the whole file being opened.

pub const SCHEME: &str = "heliumfile";
/// The most one open-ended range ("bytes=0-") answers with; the player asks again for the rest.
const RANGE_STEP: u64 = 8 << 20;

/// What the scheme answers.
pub struct Served {
    pub status: u16,
    pub body: Vec<u8>,
    pub mime: &'static str,
    /// (first byte, last byte, whole length) for a 206 answer
    pub range: Option<(u64, u64, u64)>,
}

fn percent_decode(s: &str) -> Option<String> {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' {
            let hex = std::str::from_utf8(b.get(i + 1..i + 3)?).ok()?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

fn mime_of(name: &str) -> &'static str {
    let ext = name
        .rsplit_once('.')
        .map(|(_, e)| e.to_ascii_lowercase())
        .unwrap_or_default();
    match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "bmp" => "image/bmp",
        "pdf" => "application/pdf",
        "mp4" | "m4v" => "video/mp4",
        "webm" => "video/webm",
        "mov" => "video/quicktime",
        "mkv" => "video/x-matroska",
        "mp3" => "audio/mpeg",
        "m4a" | "aac" => "audio/mp4",
        "wav" => "audio/wav",
        "ogg" | "oga" => "audio/ogg",
        "opus" => "audio/opus",
        "flac" => "audio/flac",
        "weba" => "audio/webm",
        "txt" | "md" | "csv" | "log" => "text/plain; charset=utf-8",
        "vrm" | "glb" => "model/gltf-binary",
        _ => "application/octet-stream",
    }
}

/// "bytes=a-b", "bytes=a-", "bytes=-n" against a file of `len` bytes: (first, last) inclusive.
fn parse_range(h: &str, len: u64) -> Option<(u64, u64)> {
    let spec = h.trim().strip_prefix("bytes=")?;
    if spec.contains(',') || len == 0 {
        return None; // one range only
    }
    let (a, b) = spec.split_once('-')?;
    let (first, last) = match (a.trim(), b.trim()) {
        ("", n) => {
            let n: u64 = n.parse().ok()?;
            (len.saturating_sub(n), len - 1)
        }
        (a, "") => {
            let a: u64 = a.parse().ok()?;
            (a, (a + RANGE_STEP - 1).min(len - 1))
        }
        (a, b) => (a.parse().ok()?, b.parse::<u64>().ok()?.min(len - 1)),
    };
    (first <= last && first < len).then_some((first, last))
}

/// Serves `/library/<file>`, `/media/<file>`, `/music/<file>` or `/doc-media/<file>` from the data folder.
pub fn serve(data: &Path, uri_path: &str, range: Option<&str>) -> Served {
    let fail = |status: u16| Served {
        status,
        body: Vec::new(),
        mime: "text/plain",
        range: None,
    };
    let Some(path) = percent_decode(uri_path) else {
        return fail(400);
    };
    let mut parts = path.trim_start_matches('/').splitn(2, '/');
    let (Some(folder), Some(name)) = (parts.next(), parts.next()) else {
        return fail(404);
    };
    let plain_name = !name.is_empty()
        && name.len() <= 255
        && !name.starts_with('.')
        && !name.contains(['/', '\\', '\0', ':'])
        && name != "..";
    if !FOLDERS.contains(&folder) || !plain_name {
        return fail(404);
    }
    let file = data.join(folder).join(name);
    if !file.is_file() {
        return fail(404);
    }
    let sealed = sealed_with(&file);
    if sealed.as_ref().is_some_and(|w| w.key().is_err())
        || (is_whole_sealed(&file) && lock::key_copy().is_none())
    {
        return fail(403); // sealed and Helium is locked
    }
    let mime = mime_of(name);
    let len = match plain_len(&file) {
        Ok(l) => l,
        Err(_) => return fail(500),
    };
    match range.and_then(|h| parse_range(h, len)) {
        Some((first, last)) => match read_range(&file, first, last + 1) {
            Ok((body, len)) => Served {
                status: 206,
                body,
                mime,
                range: Some((first, last, len)),
            },
            Err(_) => fail(500),
        },
        None if range.is_some() && len > 0 => fail(416),
        None => {
            if len > vault::VIEW_MAX {
                return fail(413); // asked whole and too big to hold: players ask in ranges
            }
            match read(&file) {
                Ok(b) => Served {
                    status: 200,
                    body: b.to_vec(),
                    mime,
                    range: None,
                },
                Err(_) => fail(500),
            }
        }
    }
}

// ------------------------------------------------------------------ turning the lock on and off
// Turning the lock on seals these folders in the background, one file at a time, after setup and
// after every unlock (an interrupted run, or files that came in while it ran, are done next time);
// the page is told the progress. Turning it off stops that and opens every file first.

use std::sync::atomic::{AtomicBool, Ordering};
static SEALING: AtomicBool = AtomicBool::new(false);
static STOP: AtomicBool = AtomicBool::new(false);
/// How long turning the lock off waits for the sealing thread to notice it should stop.
const STOP_WAIT_MS: u64 = 30_000;

/// The plain files still to seal.
pub fn plain_files(data_dir: &Path) -> Vec<PathBuf> {
    all_files(data_dir)
        .into_iter()
        .filter(|p| !is_sealed(p))
        .collect()
}

/// Seals every plain file in the background; `progress(done, total)` after each one, and once at
/// the end. Does nothing if a run is going already or nothing is left.
pub fn seal_all_in_background(data_dir: PathBuf, progress: impl Fn(usize, usize) + Send + 'static) {
    if SEALING.swap(true, Ordering::SeqCst) {
        return;
    }
    let started = std::thread::Builder::new()
        .name("lock-seal-files".into())
        .spawn(move || {
            let todo = plain_files(&data_dir);
            let total = todo.len();
            let mut done = 0;
            for p in todo {
                if STOP.load(Ordering::SeqCst) || !lock::enabled() || lock::key_copy().is_none() {
                    break; // turned off, or locked: the next unlock goes on
                }
                match seal_in_place(&p) {
                    Ok(_) => done += 1,
                    Err(e) => eprintln!("could not seal {}: {e}", p.display()),
                }
                progress(done, total);
            }
            if total == 0 {
                progress(0, 0);
            }
            SEALING.store(false, Ordering::SeqCst);
        });
    if started.is_err() {
        SEALING.store(false, Ordering::SeqCst);
    }
}

/// Opens every sealed file back to plain (turning the lock off). Stops the sealing thread first.
pub fn open_all(data_dir: &Path) -> Result<usize, String> {
    STOP.store(true, Ordering::SeqCst);
    let mut waited = 0;
    while SEALING.load(Ordering::SeqCst) && waited < STOP_WAIT_MS {
        std::thread::sleep(std::time::Duration::from_millis(50));
        waited += 50;
    }
    let mut n = 0;
    let result = (|| {
        for p in all_files(data_dir) {
            if open_in_place(&p)? {
                n += 1;
            }
        }
        Ok(n)
    })();
    STOP.store(false, Ordering::SeqCst);
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d =
            std::env::temp_dir().join(format!("helium-lockfiles-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        for f in FOLDERS {
            fs::create_dir_all(d.join(f)).unwrap();
        }
        d
    }
    fn bytes(n: usize) -> Vec<u8> {
        (0..n).map(|i| (i * 31 % 251) as u8).collect()
    }

    /// 3.1: page pictures, and the ones set aside, are sealed with the lock and open without it
    #[test]
    fn page_pictures_are_sealed_and_opened_with_the_others() {
        let d = tmp("pages");
        let used = d.join("doc-media/1.png");
        let aside = d.join("doc-media/.unused/2.png");
        fs::create_dir_all(d.join("doc-media/.unused")).unwrap();
        for p in [&used, &aside] {
            fs::write(p, bytes(500)).unwrap();
        }
        let _rec = lock::setup(&d, "correct horse battery").unwrap();
        for p in plain_files(&d) {
            assert!(seal_in_place(&p).unwrap());
        }
        assert!(is_sealed(&used) && is_sealed(&aside));
        assert_eq!(serve(&d, "/doc-media/1.png", None).body, bytes(500));
        assert_eq!(serve(&d, "/doc-media/.unused/2.png", None).status, 404);
        assert_eq!(
            serve(&d, "/doc-media/../calendar-data.json", None).status,
            404
        );
        for p in all_files(&d) {
            assert!(open_in_place(&p).unwrap());
        }
        assert_eq!(fs::read(&aside).unwrap(), bytes(500));
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn sealed_files_read_whole_and_in_ranges_at_every_edge() {
        let d = tmp("ranges");
        let _rec = lock::setup(&d, "correct horse battery").unwrap();
        for len in [0, 1, PIECE - 1, PIECE, PIECE + 1, 2 * PIECE + 7] {
            let plain = bytes(len);
            let p = d.join("media").join(format!("{len}.bin"));
            write(&p, &plain).unwrap();
            assert!(is_sealed(&p), "{len}: sealed while the lock is on");
            let raw = fs::read(&p).unwrap();
            if len >= 64 {
                assert!(
                    !raw.windows(32).any(|w| w == &plain[..32]),
                    "{len}: the plain bytes are not on disk"
                );
            }
            assert_eq!(plain_len(&p).unwrap(), len as u64);
            assert_eq!(&*read(&p).unwrap(), &plain[..], "{len}: whole");
            for (a, b) in [
                (0, 1),
                (0, len),
                (len.saturating_sub(3), len),
                (PIECE - 2, PIECE + 2),
                (PIECE, PIECE + 5),
            ] {
                let (a, b) = (a.min(len), b.min(len));
                let (got, total) = read_range(&p, a as u64, b as u64).unwrap();
                assert_eq!(total, len as u64);
                assert_eq!(got, plain[a..b].to_vec(), "{len}: {a}..{b}");
            }
            // the reader seeks as a decoder would
            let mut r = Reader::open(&p).unwrap();
            if len > 10 {
                r.seek(SeekFrom::Start((len - 10) as u64)).unwrap();
                let mut tail = Vec::new();
                r.read_to_end(&mut tail).unwrap();
                assert_eq!(tail, plain[len - 10..].to_vec());
            }
        }
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn a_changed_or_cut_file_is_refused_and_a_locked_one_is_not_served() {
        let d = tmp("tamper");
        let _rec = lock::setup(&d, "correct horse battery").unwrap();
        let p = d.join("library").join("1-clip.mp4");
        let plain = bytes(PIECE + 100);
        write(&p, &plain).unwrap();
        let mut raw = fs::read(&p).unwrap();
        raw[MAGIC.len() + PREFIX_LEN + 10] ^= 1;
        fs::write(&p, &raw).unwrap();
        assert!(read(&p).is_err(), "a changed byte");
        write(&p, &plain).unwrap();
        let raw = fs::read(&p).unwrap();
        fs::write(&p, &raw[..raw.len() - 20]).unwrap();
        assert!(read(&p).is_err(), "cut short");
        write(&p, &plain).unwrap();
        let ok = serve(&d, "/library/1-clip.mp4", Some("bytes=0-9"));
        assert_eq!((ok.status, ok.body.clone()), (206, plain[..10].to_vec()));
        assert_eq!(ok.range, Some((0, 9, plain.len() as u64)));
        assert_eq!(ok.mime, "video/mp4");
        lock::lock_now();
        assert_eq!(
            serve(&d, "/library/1-clip.mp4", Some("bytes=0-9")).status,
            403,
            "locked: nothing is served"
        );
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn the_scheme_only_serves_plain_names_in_the_three_folders() {
        let d = tmp("names");
        fs::write(d.join("library").join("a b.txt"), b"hello").unwrap();
        fs::write(d.join("calendar-data.json"), b"{}").unwrap();
        assert_eq!(
            serve(&d, "/library/a%20b.txt", None).body,
            b"hello".to_vec(),
            "plain files too, percent-decoded"
        );
        for bad in [
            "/library/../calendar-data.json",
            "/library/%2e%2e%2fcalendar-data.json",
            "/backups/x.json",
            "/library/",
            "/library/.text",
            "/library/a\\b",
            "/calendar-data.json",
            "/library/%zz",
        ] {
            assert_ne!(serve(&d, bad, None).status, 200, "{bad}");
        }
        assert_eq!(
            serve(&d, "/library/a%20b.txt", Some("bytes=2-")).body,
            b"llo".to_vec()
        );
        assert_eq!(
            serve(&d, "/library/a%20b.txt", Some("bytes=-2")).body,
            b"lo".to_vec()
        );
        assert_eq!(
            serve(&d, "/library/a%20b.txt", Some("bytes=9-12")).status,
            416
        );
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn turning_the_lock_on_seals_in_place_and_off_opens_again() {
        let d = tmp("onoff");
        let a = d.join("music").join("1-song.mp3");
        let b = d.join("library").join("2-book.epub");
        fs::write(&a, bytes(3 * PIECE / 2)).unwrap();
        fs::write(&b, bytes(1000)).unwrap();
        let _rec = lock::setup(&d, "correct horse battery").unwrap();
        assert_eq!(plain_files(&d).len(), 2);
        for p in plain_files(&d) {
            seal_in_place(&p).unwrap();
        }
        assert!(plain_files(&d).is_empty() && is_sealed(&a) && is_sealed(&b));
        assert_eq!(&*read(&a).unwrap(), &bytes(3 * PIECE / 2)[..]);
        assert_eq!(open_all(&d).unwrap(), 2);
        assert!(!is_sealed(&a) && !is_sealed(&b));
        assert_eq!(fs::read(&b).unwrap(), bytes(1000));
        let _ = fs::remove_dir_all(&d);
    }
}
