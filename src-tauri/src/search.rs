//! Search across everything: a full-text index kept beside the user's data.
//!
//! The index (`<data>/index.sqlite`, SQLite FTS5) is *derived*: `calendar-data.json` and the
//! Library's text files stay the source of truth. Deleting the index, or finding it damaged,
//! costs one rebuild and never any data (decision record 002).
//!
//! Ownership and threads:
//! - One indexer thread owns the only write connection. It is woken through a bounded channel
//!   (capacity 1) and always indexes the *latest* snapshot left in `Shared::latest`, so a burst
//!   of saves costs one pass and at most one snapshot is held in memory.
//! - Queries open their own short-lived read-only connection on the caller's thread (a Tauri
//!   worker, never the window thread). WAL mode lets them run while the indexer writes.
//! - The thread ends when `Search` is dropped (the channel closes). On app exit the process
//!   ends with it; an interrupted write is rolled back by SQLite on the next open.

use rusqlite::{params, Connection, OpenFlags};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicU8, Ordering},
        mpsc::{sync_channel, Receiver, SyncSender},
        Arc, Mutex,
    },
    time::Duration,
};

pub const INDEX_FILE: &str = "index.sqlite";
/// With the workspace lock on, the index lives in memory only (one shared in-memory database for
/// the indexer and the queries), so nothing readable is written to disk.
const MEMORY_INDEX: &str = "file:helium-search-index?mode=memory&cache=shared";
fn index_path(data_dir: &Path) -> PathBuf {
    if crate::lock::enabled() {
        PathBuf::from(MEMORY_INDEX)
    } else {
        data_dir.join(INDEX_FILE)
    }
}
/// Bump when the tables or what gets indexed change: older index files are rebuilt.
const INDEX_SCHEMA: &str = "4";
/// At most this much of one item's text is indexed (a 12 MB library file still opens in the
/// reader; search covers its first part).
const MAX_BODY_BYTES: usize = 2 * 1024 * 1024;
/// Most results one query returns, whatever the caller asks for.
const MAX_RESULTS: u32 = 60;
/// Longest query that is looked at.
const MAX_QUERY_CHARS: usize = 200;
/// Most words of a query that are used.
const MAX_QUERY_TERMS: usize = 8;
/// How long a query waits for a busy index before giving up.
const BUSY_WAIT: Duration = Duration::from_millis(250);
/// Words either side of a match in a result's preview.
const SNIPPET_WORDS: u32 = 12;
/// Marks around the matched words in a preview; the page turns them into highlights.
pub const MARK_OPEN: char = '\u{1}';
pub const MARK_CLOSE: char = '\u{2}';

const ST_OPENING: u8 = 0;
const ST_REBUILDING: u8 = 1;
const ST_READY: u8 = 2;
const ST_UNAVAILABLE: u8 = 3;

struct Shared {
    /// The newest saved data waiting to be indexed (replaced, never queued).
    latest: Mutex<Option<Value>>,
    status: AtomicU8,
    /// The index is to be made anew: what was removed from it can linger in the file otherwise.
    anew: AtomicBool,
}

/// Handle kept in the app state. Dropping it stops the indexer thread.
pub struct Search {
    wake: SyncSender<()>,
    shared: Arc<Shared>,
    db: PathBuf,
}

/// One searchable thing, flattened to text.
#[derive(Debug, PartialEq)]
struct Doc {
    kind: &'static str,
    id: String,
    title: String,
    body: String,
    tags: String,
    hash: i64,
}

/// Starts the indexer for the data folder. Never fails: if the index cannot be made, search
/// reports "unavailable" and the page falls back to matching titles itself.
pub fn start(data_dir: &Path) -> Search {
    let (wake, rx) = sync_channel::<()>(1);
    let shared = Arc::new(Shared {
        latest: Mutex::new(None),
        status: AtomicU8::new(ST_OPENING),
        anew: AtomicBool::new(false),
    });
    let db = index_path(data_dir);
    let (dir, shared2) = (data_dir.to_path_buf(), shared.clone());
    let spawned = std::thread::Builder::new()
        .name("search-index".into())
        .spawn(move || indexer(&dir, &shared2, rx));
    if spawned.is_err() {
        shared.status.store(ST_UNAVAILABLE, Ordering::Relaxed);
    }
    Search { wake, shared, db }
}

impl Search {
    /// Hands the indexer the data that was just saved. Never blocks.
    pub fn submit(&self, data: Value) {
        if let Ok(mut slot) = self.shared.latest.lock() {
            *slot = Some(data);
        }
        // A full channel means a wake-up is already pending, which will pick this snapshot up.
        let _ = self.wake.try_send(());
    }

    /// Throws the index away with the next save and makes it from that: for something that got a lock, whose words must
    /// not stay behind in the file.
    pub fn start_over(&self) {
        self.shared.anew.store(true, Ordering::Relaxed);
    }

    pub fn status(&self) -> &'static str {
        match self.shared.status.load(Ordering::Relaxed) {
            ST_READY => "ready",
            ST_UNAVAILABLE => "unavailable",
            _ => "indexing",
        }
    }

    /// `{ status, results: [{ kind, id, title, snippet }] }`, best matches first.
    pub fn query(&self, text: &str, limit: u32) -> Value {
        let status = self.status();
        if status != "ready" {
            return json!({ "status": status, "results": [] });
        }
        match query_db(&self.db, text, limit) {
            Ok(results) => json!({ "status": "ready", "results": results }),
            Err(e) => {
                eprintln!("search: query failed: {e}");
                // the file was taken away under us (the workspace lock does, or a cleaner): made anew with the next save
                if self.db != Path::new(MEMORY_INDEX) && !self.db.exists() {
                    self.start_over();
                }
                json!({ "status": "unavailable", "results": [] })
            }
        }
    }
}

// ------------------------------------------------------------------ indexer thread

fn indexer(data_dir: &Path, shared: &Shared, rx: Receiver<()>) {
    let db = index_path(data_dir);
    let (mut conn, fresh) = match open_index(&db) {
        Ok(x) => x,
        Err(e) => {
            eprintln!("search: index unavailable: {e}");
            shared.status.store(ST_UNAVAILABLE, Ordering::Relaxed);
            return;
        }
    };
    shared.status.store(
        if fresh { ST_REBUILDING } else { ST_READY },
        Ordering::Relaxed,
    );
    // Catch up with whatever is on disk (the app may have been closed mid-save, or the index
    // deleted). A snapshot submitted meanwhile wins, because it is newer.
    let first = take_latest(shared).or_else(|| read_data_file(data_dir));
    if let Some(data) = first {
        run_sync(&mut conn, data_dir, &data, shared);
    } else {
        shared.status.store(ST_READY, Ordering::Relaxed);
    }
    while rx.recv().is_ok() {
        if let Some(data) = take_latest(shared) {
            if shared.anew.swap(false, Ordering::Relaxed) && db != Path::new(MEMORY_INDEX) {
                shared.status.store(ST_REBUILDING, Ordering::Relaxed);
                drop(conn);
                remove_index_files(&db);
                conn = match open_index(&db) {
                    Ok((c, _)) => c,
                    Err(e) => {
                        eprintln!("search: index unavailable: {e}");
                        shared.status.store(ST_UNAVAILABLE, Ordering::Relaxed);
                        return;
                    }
                };
            }
            run_sync(&mut conn, data_dir, &data, shared);
        }
    }
}

fn take_latest(shared: &Shared) -> Option<Value> {
    shared.latest.lock().ok().and_then(|mut slot| slot.take())
}

fn run_sync(conn: &mut Connection, data_dir: &Path, data: &Value, shared: &Shared) {
    match sync(conn, data_dir, data) {
        Ok(_) => shared.status.store(ST_READY, Ordering::Relaxed),
        Err(e) => {
            // The index stays usable with what it had; the next save tries again.
            eprintln!("search: could not update the index: {e}");
            if shared.status.load(Ordering::Relaxed) != ST_READY {
                shared.status.store(ST_UNAVAILABLE, Ordering::Relaxed);
            }
        }
    }
}

/// Reads the data file as it is, with none of `storage::load`'s recovery side effects.
fn read_data_file(data_dir: &Path) -> Option<Value> {
    let text = fs::read_to_string(data_dir.join(crate::storage::DATA_FILE)).ok()?;
    serde_json::from_str(&text).ok()
}

/// Opens the index, replacing it when it is missing, damaged or from another index schema.
/// Returns the connection and whether the index starts empty.
fn open_index(db: &Path) -> rusqlite::Result<(Connection, bool)> {
    if db.exists() {
        match open_existing(db) {
            Ok(Some(conn)) => return Ok((conn, false)),
            Ok(None) => {}
            Err(e) => eprintln!("search: index damaged, rebuilding: {e}"),
        }
        remove_index_files(db);
    }
    let conn = Connection::open(db)?;
    configure(&conn)?;
    conn.execute_batch(
        "CREATE TABLE item(rowid INTEGER PRIMARY KEY, kind TEXT NOT NULL, id TEXT NOT NULL,
                           title TEXT NOT NULL, hash INTEGER NOT NULL, UNIQUE(kind, id));
         CREATE VIRTUAL TABLE item_fts USING fts5(title, body, tags,
                           tokenize = 'unicode61 remove_diacritics 2', prefix = '2 3');
         CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);",
    )?;
    conn.execute(
        "INSERT INTO meta(key, value) VALUES ('schema', ?1)",
        params![INDEX_SCHEMA],
    )?;
    Ok((conn, true))
}

/// `Ok(None)` means the file is sound but from another index schema.
fn open_existing(db: &Path) -> rusqlite::Result<Option<Connection>> {
    let conn = Connection::open(db)?;
    configure(&conn)?;
    let check: String = conn.query_row("PRAGMA quick_check", [], |r| r.get(0))?;
    if check != "ok" {
        return Err(rusqlite::Error::InvalidQuery);
    }
    let schema: String =
        conn.query_row("SELECT value FROM meta WHERE key = 'schema'", [], |r| {
            r.get(0)
        })?;
    Ok((schema == INDEX_SCHEMA).then_some(conn))
}

fn configure(conn: &Connection) -> rusqlite::Result<()> {
    conn.busy_timeout(BUSY_WAIT)?;
    // WAL: readers are not blocked by the indexer. NORMAL: an OS crash can lose the last
    // index update, which the next start repairs from the data file.
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "synchronous", "NORMAL")?;
    Ok(())
}

pub fn remove_index_files(db: &Path) {
    for suffix in ["", "-wal", "-shm"] {
        let mut name = db.as_os_str().to_owned();
        name.push(suffix);
        let _ = fs::remove_file(PathBuf::from(name));
    }
}

/// Makes the index match `data`: adds new items, rewrites changed ones, removes missing ones.
/// Unchanged items (same hash) are skipped. Returns how many rows were written or removed.
fn sync(conn: &mut Connection, data_dir: &Path, data: &Value) -> rusqlite::Result<usize> {
    let mut known: HashMap<(String, String), (i64, i64)> = HashMap::new();
    {
        let mut stmt = conn.prepare("SELECT kind, id, rowid, hash FROM item")?;
        let rows = stmt.query_map([], |r| {
            Ok((
                (r.get::<_, String>(0)?, r.get::<_, String>(1)?),
                (r.get::<_, i64>(2)?, r.get::<_, i64>(3)?),
            ))
        })?;
        for row in rows {
            let (key, value) = row?;
            known.insert(key, value);
        }
    }
    let mut changed = 0;
    let tx = conn.transaction()?;
    for mut doc in docs(data) {
        let key = (doc.kind.to_string(), doc.id.clone());
        let old = known.remove(&key);
        if let Some((_, hash)) = old {
            if hash == doc.hash {
                continue;
            }
        }
        if doc.kind == "library" && doc.body.is_empty() {
            // the file's text was extracted at import time; read it only for new or changed items
            doc.body = library_text(data_dir, data, &doc.id);
        }
        truncate_on_char(&mut doc.body, MAX_BODY_BYTES);
        let rowid = match old {
            Some((rowid, _)) => {
                tx.execute("DELETE FROM item_fts WHERE rowid = ?1", params![rowid])?;
                tx.execute(
                    "UPDATE item SET title = ?1, hash = ?2 WHERE rowid = ?3",
                    params![doc.title, doc.hash, rowid],
                )?;
                rowid
            }
            None => {
                tx.execute(
                    "INSERT INTO item(kind, id, title, hash) VALUES (?1, ?2, ?3, ?4)",
                    params![doc.kind, doc.id, doc.title, doc.hash],
                )?;
                tx.last_insert_rowid()
            }
        };
        tx.execute(
            "INSERT INTO item_fts(rowid, title, body, tags) VALUES (?1, ?2, ?3, ?4)",
            params![rowid, doc.title, doc.body, doc.tags],
        )?;
        changed += 1;
    }
    for (rowid, _) in known.into_values() {
        tx.execute("DELETE FROM item_fts WHERE rowid = ?1", params![rowid])?;
        tx.execute("DELETE FROM item WHERE rowid = ?1", params![rowid])?;
        changed += 1;
    }
    tx.commit()?;
    Ok(changed)
}

fn library_text(data_dir: &Path, data: &Value, id: &str) -> String {
    let file = data
        .pointer("/library/items")
        .and_then(Value::as_array)
        .and_then(|items| items.iter().find(|it| str_of(it, "id") == id))
        .map(|it| str_of(it, "file"))
        .unwrap_or_default();
    // file_path refuses anything that could leave the library folder
    if file.is_empty() || crate::library::file_path(data_dir, file).is_err() {
        return String::new();
    }
    let path = crate::library::dir(data_dir)
        .join(".text")
        .join(format!("{file}.txt"));
    match fs::read(&path).map(|b| crate::lock::open_bytes(&b)) {
        Ok(Ok(bytes)) => {
            let end = bytes.len().min(MAX_BODY_BYTES + 4);
            String::from_utf8_lossy(&bytes[..end]).into_owned()
        }
        _ => String::new(),
    }
}

// ------------------------------------------------------------------ data -> documents

fn str_of<'a>(v: &'a Value, key: &str) -> &'a str {
    v.get(key).and_then(Value::as_str).unwrap_or("")
}

fn list<'a>(data: &'a Value, pointer: &str) -> &'a [Value] {
    data.pointer(pointer)
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[])
}

/// FNV-1a, written out so the value is the same in every build (std's hasher is not promised
/// to be).
fn fnv1a(parts: &[&str]) -> i64 {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for part in parts {
        for b in part.bytes().chain(std::iter::once(0xff)) {
            h ^= u64::from(b);
            h = h.wrapping_mul(0x0000_0100_0000_01b3);
        }
    }
    h as i64
}

fn doc(kind: &'static str, id: &str, title: &str, body: String, tags: String) -> Option<Doc> {
    if id.is_empty() || (title.trim().is_empty() && body.trim().is_empty() && tags.is_empty()) {
        return None;
    }
    let hash = fnv1a(&[kind, title, &body, &tags]);
    Some(Doc {
        kind,
        id: id.to_string(),
        title: title.trim().to_string(),
        body,
        tags,
        hash,
    })
}

/// Everything in the data file that can be searched. Library items come back with an empty
/// body: `sync` fills it from the extracted text file only when the item is new or changed.
fn docs(data: &Value) -> Vec<Doc> {
    let mut out = Vec::new();
    let categories: HashMap<&str, &str> = list(data, "/categories")
        .iter()
        .map(|c| (str_of(c, "id"), str_of(c, "name")))
        .collect();
    for ev in list(data, "/events") {
        let kind = if ev.get("board").is_some_and(|b| !b.is_null()) {
            "card"
        } else if str_of(ev, "type") == "task" {
            "task"
        } else {
            "event"
        };
        let mut body = str_of(ev, "notes").to_string();
        for line in list(ev, "/checklist") {
            body.push('\n');
            body.push_str(str_of(line, "text"));
        }
        let tags = categories
            .get(str_of(ev, "category"))
            .copied()
            .unwrap_or("")
            .to_string();
        out.extend(doc(kind, str_of(ev, "id"), str_of(ev, "title"), body, tags));
    }
    for n in list(data, "/notes") {
        let body = strip_html(str_of(n, "html"));
        out.extend(doc(
            "note",
            str_of(n, "id"),
            str_of(n, "title"),
            body,
            String::new(),
        ));
    }
    for p in list(data, "/life/posts") {
        out.extend(doc(
            "life",
            str_of(p, "id"),
            str_of(p, "title"),
            strip_html(str_of(p, "html")),
            join_tags(p),
        ));
    }
    // 3.1: project pages; the project's name is a tag, so searching it finds its pages
    let projects: HashMap<&str, &str> = list(data, "/workspaces")
        .iter()
        .map(|w| (str_of(w, "id"), str_of(w, "name")))
        .collect();
    for p in list(data, "/pages") {
        let body = format!(
            "{}\n{}",
            str_of(p, "summary"),
            strip_html(str_of(p, "html"))
        );
        let tags = projects.get(str_of(p, "ws")).copied().unwrap_or("");
        out.extend(doc(
            "page",
            str_of(p, "id"),
            str_of(p, "title"),
            body,
            tags.to_string(),
        ));
    }
    // 3.6: the entries of portfolios; the portfolio's name is a tag
    for f in list(data, "/folios") {
        for x in list(f, "/items") {
            out.extend(doc(
                "folio",
                str_of(x, "id"),
                str_of(x, "title"),
                format!("{}\n{}", str_of(x, "sub"), strip_html(str_of(x, "html"))),
                format!("{} {}", join_tags(x), str_of(f, "name")),
            ));
        }
    }
    for r in list(data, "/reminders") {
        out.extend(doc(
            "reminder",
            str_of(r, "id"),
            str_of(r, "text"),
            String::new(),
            String::new(),
        ));
    }
    for c in list(data, "/flash/cards") {
        out.extend(doc(
            "flash",
            str_of(c, "id"),
            str_of(c, "front"),
            str_of(c, "back").to_string(),
            String::new(),
        ));
    }
    for it in list(data, "/library/items") {
        // the file name and size stand in for the file's content in the hash: text is
        // extracted once at import, so the same file means the same text
        // `textAt`: a PDF's text, read later by the page's PDF reader, has arrived
        let stamp = format!(
            "{}|{}|{}",
            str_of(it, "file"),
            it.get("size").and_then(Value::as_u64).unwrap_or(0),
            it.get("textAt").and_then(Value::as_u64).unwrap_or(0)
        );
        let tags = join_tags(it);
        let id = str_of(it, "id");
        let title = str_of(it, "title");
        if id.is_empty() {
            continue;
        }
        // a document written in the app has no file: its text is right here
        let written = strip_html(str_of(it, "html"));
        out.push(Doc {
            kind: "library",
            id: id.to_string(),
            title: title.trim().to_string(),
            hash: fnv1a(&["library", title, &tags, &stamp, &written]),
            body: written,
            tags,
        });
    }
    out
}

fn join_tags(v: &Value) -> String {
    list(v, "/tags")
        .iter()
        .filter_map(Value::as_str)
        .collect::<Vec<_>>()
        .join(" ")
}

/// `strip_html` for other modules (the online library uses it on abstracts).
pub fn plain_text(html: &str) -> String {
    strip_html(html)
}

/// Text of a small piece of the app's own rich text: tags dropped, the few entities the editor
/// writes decoded. Not a general HTML parser; it only has to make words findable.
fn strip_html(html: &str) -> String {
    let mut out = String::with_capacity(html.len());
    let mut in_tag = false;
    for c in html.chars() {
        match c {
            '<' => {
                in_tag = true;
                out.push(' ');
            }
            '>' if in_tag => in_tag = false,
            _ if !in_tag => out.push(c),
            _ => {}
        }
    }
    out.replace("&nbsp;", " ")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&amp;", "&")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn truncate_on_char(s: &mut String, max: usize) {
    if s.len() > max {
        let mut cut = max;
        while !s.is_char_boundary(cut) {
            cut -= 1;
        }
        s.truncate(cut);
    }
}

// ------------------------------------------------------------------ queries

/// Turns what the user typed into an FTS5 query: every word must match, as a prefix. Words are
/// quoted, so nothing typed can act as query syntax. `None` when there is nothing to search
/// for (empty, or punctuation only).
fn fts_query(text: &str) -> Option<String> {
    let capped: String = text.chars().take(MAX_QUERY_CHARS).collect();
    let terms: Vec<String> = capped
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty())
        .take(MAX_QUERY_TERMS)
        .map(|w| format!("\"{w}\"*"))
        .collect();
    (!terms.is_empty()).then(|| terms.join(" "))
}

fn query_db(db: &Path, text: &str, limit: u32) -> rusqlite::Result<Vec<Value>> {
    let Some(fts) = fts_query(text) else {
        return Ok(Vec::new());
    };
    let conn = Connection::open_with_flags(
        db,
        OpenFlags::SQLITE_OPEN_READ_ONLY
            | OpenFlags::SQLITE_OPEN_NO_MUTEX
            | OpenFlags::SQLITE_OPEN_URI,
    )?;
    conn.busy_timeout(BUSY_WAIT)?;
    let sql = format!(
        "SELECT item.kind, item.id, item.title,
                snippet(item_fts, 1, char({open}), char({close}), '…', {words})
         FROM item_fts JOIN item ON item.rowid = item_fts.rowid
         WHERE item_fts MATCH ?1
         ORDER BY bm25(item_fts, 8.0, 1.0, 4.0)
         LIMIT ?2",
        open = MARK_OPEN as u32,
        close = MARK_CLOSE as u32,
        words = SNIPPET_WORDS,
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![fts, limit.clamp(1, MAX_RESULTS)], |r| {
        Ok(json!({
            "kind": r.get::<_, String>(0)?,
            "id": r.get::<_, String>(1)?,
            "title": r.get::<_, String>(2)?,
            "snippet": r.get::<_, String>(3)?,
        }))
    })?;
    rows.collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    fn temp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "helium-search-{tag}-{}-{:?}",
            std::process::id(),
            std::thread::current().id()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("test folder");
        dir
    }

    fn sample() -> Value {
        json!({
            "categories": [{ "id": "c1", "name": "Work" }],
            "events": [
                { "id": "e1", "type": "event", "title": "Mitochondria seminar", "notes": "Room 4", "category": "c1" },
                { "id": "t1", "type": "task", "title": "Buy milk", "checklist": [{ "text": "oat" }] },
                { "id": "k1", "type": "task", "title": "Ship build", "board": "b1", "list": "l1" }
            ],
            "notes": [{ "id": "n1", "title": "Ideas", "html": "<b>Krebs</b>&nbsp;cycle &amp; ATP" }],
            "life": { "posts": [{ "id": "p1", "title": "Sleep", "html": "<p>Seven hours</p>", "tags": ["brain"] }] },
            "workspaces": [{ "id": "w1", "name": "Explorers", "boards": [] }],
            "pages": [{ "id": "g1", "ws": "w1", "title": "Combat design", "summary": "How posture feels", "html": "<h1>Clash</h1><p>Both sides <b>recoil</b></p><img data-file=\"17.png\">" }],
            "reminders": [{ "id": "r1", "text": "Call the dentist" }],
            "flash": { "cards": [{ "id": "f1", "deck": "d", "front": "Gram stain steps", "back": "crystal violet, iodine, alcohol, safranin" }] },
            "library": { "items": [{ "id": "l1", "file": "paper.txt", "title": "A paper", "size": 10, "tags": ["bio"] },
                { "id": "l2", "file": "", "written": true, "title": "Lab diary", "html": "<h1>Day one</h1><p>Plated the <b>streptomyces</b> cultures</p>" }] }
        })
    }

    fn open(dir: &Path) -> Connection {
        open_index(&dir.join(INDEX_FILE)).expect("index opens").0
    }

    fn ids(results: &[Value]) -> Vec<String> {
        results
            .iter()
            .map(|r| {
                format!(
                    "{}:{}",
                    r["kind"].as_str().unwrap_or(""),
                    r["id"].as_str().unwrap_or("")
                )
            })
            .collect()
    }

    #[test]
    fn query_is_quoted_and_prefixed() {
        assert_eq!(
            fts_query("mito cell").as_deref(),
            Some("\"mito\"* \"cell\"*")
        );
        assert_eq!(
            fts_query("a\"b OR c*").as_deref(),
            Some("\"a\"* \"b\"* \"OR\"* \"c\"*")
        );
        assert_eq!(fts_query(""), None);
        assert_eq!(fts_query("  ?!*\" -- "), None);
        let many = "w ".repeat(50);
        assert_eq!(
            fts_query(&many).map(|q| q.split(' ').count()),
            Some(MAX_QUERY_TERMS)
        );
    }

    #[test]
    fn html_becomes_plain_words() {
        assert_eq!(
            strip_html("<b>Krebs</b>&nbsp;cycle &amp; ATP<br>next"),
            "Krebs cycle & ATP next"
        );
        assert_eq!(strip_html("a > b"), "a > b");
        assert_eq!(strip_html(""), "");
    }

    #[test]
    fn every_kind_is_found() {
        let dir = temp_dir("kinds");
        fs::create_dir_all(dir.join("library/.text")).expect("folders");
        fs::write(dir.join("library/.text/paper.txt.txt"), "ribosome assembly").expect("text");
        let mut conn = open(&dir);
        sync(&mut conn, &dir, &sample()).expect("sync");
        let db = dir.join(INDEX_FILE);
        let find = |q: &str| ids(&query_db(&db, q, 30).expect("query"));
        assert_eq!(find("mito"), ["event:e1"]);
        assert_eq!(find("oat"), ["task:t1"]);
        assert_eq!(find("ship"), ["card:k1"]);
        assert_eq!(find("krebs atp"), ["note:n1"]);
        assert_eq!(find("brain"), ["life:p1"]);
        assert_eq!(find("dentist"), ["reminder:r1"]);
        assert_eq!(find("safranin"), ["flash:f1"]);
        assert_eq!(find("ribosome"), ["library:l1"]);
        for words in ["combat des", "posture", "recoil", "explorers"] {
            assert_eq!(find(words), ["page:g1"], "a project page by {words}");
        }
        assert_eq!(
            find("streptomyces"),
            ["library:l2"],
            "a document written in the app"
        );
        assert_eq!(find("work"), ["event:e1"], "category name is searchable");
        assert!(find("zzz").is_empty());
        assert!(find("?!").is_empty());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn sync_updates_removes_and_skips_unchanged() {
        let dir = temp_dir("sync");
        let mut conn = open(&dir);
        let mut data = sample();
        assert_eq!(sync(&mut conn, &dir, &data).expect("first"), 10);
        assert_eq!(
            sync(&mut conn, &dir, &data).expect("again"),
            0,
            "nothing changed"
        );
        data["events"][1]["title"] = json!("Buy bread");
        data["notes"] = json!([]);
        assert_eq!(sync(&mut conn, &dir, &data).expect("third"), 2);
        let db = dir.join(INDEX_FILE);
        assert!(query_db(&db, "milk", 30).expect("q").is_empty());
        assert_eq!(ids(&query_db(&db, "bread", 30).expect("q")), ["task:t1"]);
        assert!(
            query_db(&db, "krebs", 30).expect("q").is_empty(),
            "deleted note is gone"
        );
        // undo brings the note back
        assert_eq!(sync(&mut conn, &dir, &sample()).expect("undo"), 2);
        assert_eq!(ids(&query_db(&db, "krebs", 30).expect("q")), ["note:n1"]);
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn damaged_or_old_index_is_rebuilt() {
        let dir = temp_dir("damaged");
        let db = dir.join(INDEX_FILE);
        fs::write(&db, b"this is not a database at all, just some text").expect("write");
        let (mut conn, fresh) = open_index(&db).expect("recovers");
        assert!(fresh);
        sync(&mut conn, &dir, &sample()).expect("sync");
        conn.execute("UPDATE meta SET value = 'old' WHERE key = 'schema'", [])
            .expect("age it");
        drop(conn);
        let (_conn, fresh) = open_index(&db).expect("reopens");
        assert!(fresh, "an index from another schema starts again");
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn existing_index_is_kept() {
        let dir = temp_dir("kept");
        let db = dir.join(INDEX_FILE);
        let (mut conn, _) = open_index(&db).expect("open");
        sync(&mut conn, &dir, &sample()).expect("sync");
        drop(conn);
        let (_conn, fresh) = open_index(&db).expect("reopen");
        assert!(!fresh);
        assert_eq!(ids(&query_db(&db, "mito", 5).expect("q")), ["event:e1"]);
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn long_text_is_capped_on_a_character() {
        let mut s = "é".repeat(MAX_BODY_BYTES);
        truncate_on_char(&mut s, MAX_BODY_BYTES);
        assert!(s.len() <= MAX_BODY_BYTES && s.is_char_boundary(s.len()));
    }

    #[test]
    fn snippet_marks_the_match() {
        let dir = temp_dir("snippet");
        let mut conn = open(&dir);
        sync(&mut conn, &dir, &sample()).expect("sync");
        let hits = query_db(&dir.join(INDEX_FILE), "krebs", 5).expect("q");
        let snippet = hits[0]["snippet"].as_str().unwrap_or("");
        assert!(
            snippet.contains(&format!("{MARK_OPEN}Krebs{MARK_CLOSE}")),
            "{snippet:?}"
        );
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn the_running_indexer_follows_saves() {
        let dir = temp_dir("thread");
        fs::write(dir.join(crate::storage::DATA_FILE), sample().to_string()).expect("data");
        let search = start(&dir);
        let wait = |want: usize, q: &str| {
            let until = Instant::now() + Duration::from_secs(10);
            loop {
                let got = search.query(q, 30);
                if got["status"] == "ready" && got["results"].as_array().map(Vec::len) == Some(want)
                {
                    return;
                }
                assert!(Instant::now() < until, "timed out waiting for {q:?}: {got}");
                std::thread::sleep(Duration::from_millis(20));
            }
        };
        wait(1, "mito"); // picked up from the file on disk
        let mut data = sample();
        data["events"][0]["title"] = json!("Chloroplast seminar");
        search.submit(data);
        wait(1, "chloro");
        wait(0, "mito");
        drop(search);
        let _ = fs::remove_dir_all(dir);
    }

    /// The acceptance criterion: 10,000 items answer within 100 ms. Timing is printed; the
    /// assertion is loose because debug builds and shared test machines are slow.
    #[test]
    fn ten_thousand_items_answer_quickly() {
        let dir = temp_dir("scale");
        let events: Vec<Value> = (0..10_000)
            .map(|i| {
                json!({ "id": format!("e{i}"), "type": if i % 2 == 0 { "event" } else { "task" },
                    "title": format!("Item {i} {}", ["alpha", "bravo", "charlie", "delta"][i % 4]),
                    "notes": format!("note text number {i} about mitochondria and planning {}", i * 7) })
            })
            .collect();
        let data = json!({ "events": events });
        let mut conn = open(&dir);
        let t = Instant::now();
        assert_eq!(sync(&mut conn, &dir, &data).expect("sync"), 10_000);
        let build = t.elapsed();
        let t = Instant::now();
        assert_eq!(sync(&mut conn, &dir, &data).expect("resync"), 0);
        let resync = t.elapsed();
        let db = dir.join(INDEX_FILE);
        let mut worst = Duration::ZERO;
        for q in ["mito", "charlie 77", "item 9999", "pl", "number 12 alpha"] {
            let t = Instant::now();
            let hits = query_db(&db, q, 30).expect("query");
            worst = worst.max(t.elapsed());
            assert!(!hits.is_empty(), "{q}");
        }
        println!(
            "10,000 items: build {build:?}, unchanged re-sync {resync:?}, slowest query {worst:?}"
        );
        assert!(
            worst < Duration::from_millis(500),
            "slowest query took {worst:?}"
        );
        let _ = fs::remove_dir_all(dir);
    }
}
