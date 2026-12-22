//! 3.0 Assistants (decision 036): the door `helium-mcp` knocks on.
//!
//! Off unless the person turns Assistants on. Then Helium listens on 127.0.0.1 only, on a port
//! the system picks, and writes that port and a fresh random token to `mcp.json` in the data
//! folder (readable by this account only). `helium-mcp`, started by Claude, reads the file,
//! connects, sends the token as its first line and then tool calls, one JSON object per line.
//!
//! Rust checks the token, the lock and the sizes; it does not decide what may be shared. Every
//! call goes to the page (`mcp-call` event), which knows the areas turned on, leaves out anything
//! Sensitive, hidden or locked, asks before a write, and answers with `mcp_answer`.
//!
//! Threads: one accept thread while on, one thread per connection (at most MAX_CONNECTIONS).
//! Turning off, or leaving, sets `stop`, removes mcp.json and closes the listener; connection
//! threads end at their next read (read timeout) or when their socket is shut.

use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::mpsc::{sync_channel, SyncSender};
use std::sync::{Arc, Mutex};
use std::time::Duration;

pub const CONFIG_FILE: &str = "mcp.json";
pub const MAX_CONNECTIONS: usize = 4;
/// The largest request line, and the largest answer passed back.
pub const MAX_LINE: usize = 1 << 20;
pub const MAX_ANSWER: usize = 3 << 20;
/// How long the page may take (a write waits for the person to press Allow or Deny).
pub const ANSWER_TIMEOUT: Duration = Duration::from_secs(120);
/// A connection with no request for this long is closed (helium-mcp opens another when needed).
const IDLE: Duration = Duration::from_secs(15 * 60);
/// How often an idle connection looks at whether Assistants was turned off.
const POLL: Duration = Duration::from_secs(2);
const TOKEN_BYTES: usize = 32;
/// Tool names are short words; anything else never reaches the page.
const TOOL_NAME_MAX: usize = 40;

type Waiting = Arc<Mutex<HashMap<u64, SyncSender<Result<Value, String>>>>>;

struct Running {
    stop: Arc<AtomicBool>,
    port: u16,
    socks: Arc<Mutex<Vec<TcpStream>>>,
}

/// In AppState.
pub struct Door {
    dir: PathBuf,
    running: Mutex<Option<Running>>,
    waiting: Waiting,
    next: AtomicU64,
    /// Connections that gave the right token and are still open (what the MCP button shows).
    authed: Arc<AtomicUsize>,
    /// When an assistant last connected or asked something, ms since 1970 (0: not this run).
    last_seen: Arc<AtomicU64>,
}

/// Told when the number of connected assistants changes (the page's MCP button).
pub type OnConn = Arc<dyn Fn(usize) + Send + Sync>;

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}
/// Equal without stopping at the first different byte.
pub fn same_token(a: &str, b: &str) -> bool {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    if a.len() != b.len() {
        return false;
    }
    a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}
/// A tool name the page may be asked about: lower-case letters and underscores only.
pub fn tool_name_ok(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= TOOL_NAME_MAX
        && name.bytes().all(|b| b.is_ascii_lowercase() || b == b'_')
}

/// Writes mcp.json so only this account can read it (0600; on Windows the data folder is
/// already inside the account's own AppData).
fn write_config(dir: &Path, port: u16, token: &str) -> Result<(), String> {
    let path = dir.join(CONFIG_FILE);
    let tmp = dir.join(format!("{CONFIG_FILE}.tmp"));
    let text = json!({ "port": port, "token": token, "version": 1 }).to_string();
    {
        let mut o = std::fs::OpenOptions::new();
        o.write(true).create(true).truncate(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            o.mode(0o600);
        }
        let mut f = o.open(&tmp).map_err(|e| e.to_string())?;
        f.write_all(text.as_bytes())
            .and_then(|_| f.sync_all())
            .map_err(|e| e.to_string())?;
    }
    std::fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

impl Door {
    pub fn new(dir: &Path) -> Door {
        // a file left by a run that did not end cleanly names a port nobody listens on
        let _ = std::fs::remove_file(dir.join(CONFIG_FILE));
        Door {
            dir: dir.to_path_buf(),
            running: Mutex::new(None),
            waiting: Arc::new(Mutex::new(HashMap::new())),
            next: AtomicU64::new(1),
            authed: Arc::new(AtomicUsize::new(0)),
            last_seen: Arc::new(AtomicU64::new(0)),
        }
    }
    /// Assistants connected now (token given, connection open).
    pub fn connected(&self) -> usize {
        self.authed.load(Ordering::Relaxed)
    }
    /// When an assistant was last seen this run, ms since 1970; 0 if never.
    pub fn last_seen(&self) -> u64 {
        self.last_seen.load(Ordering::Relaxed)
    }
    pub fn port(&self) -> Option<u16> {
        self.running
            .lock()
            .ok()
            .and_then(|r| r.as_ref().map(|x| x.port))
    }
    /// Opens the door. `ask(call id, tool, args)` hands a call to the page; `locked()` says
    /// whether the workspace is locked now. Already open: nothing changes.
    pub fn start(
        &self,
        ask: impl Fn(u64, &str, &Value) + Send + Sync + 'static,
        locked: impl Fn() -> bool + Send + Sync + 'static,
        on_conn: OnConn,
    ) -> Result<u16, String> {
        let mut running = self.running.lock().map_err(|e| e.to_string())?;
        if let Some(r) = running.as_ref() {
            return Ok(r.port);
        }
        let listener = TcpListener::bind(("127.0.0.1", 0))
            .map_err(|e| format!("Helium could not open its local connection: {e}"))?;
        let port = listener.local_addr().map_err(|e| e.to_string())?.port();
        let mut raw = [0u8; TOKEN_BYTES];
        getrandom::getrandom(&mut raw).map_err(|e| e.to_string())?;
        let token = hex(&raw);
        write_config(&self.dir, port, &token)?;
        listener.set_nonblocking(true).map_err(|e| e.to_string())?;
        let stop = Arc::new(AtomicBool::new(false));
        let socks: Arc<Mutex<Vec<TcpStream>>> = Arc::new(Mutex::new(Vec::new()));
        let live = Arc::new(AtomicUsize::new(0));
        let (ask, locked) = (Arc::new(ask), Arc::new(locked));
        let (authed, seen) = (self.authed.clone(), self.last_seen.clone());
        let (stop2, socks2, waiting, next) = (
            stop.clone(),
            socks.clone(),
            self.waiting.clone(),
            Arc::new(AtomicU64::new(self.next.load(Ordering::Relaxed))),
        );
        std::thread::Builder::new()
            .name("mcp-accept".into())
            .spawn(move || {
                while !stop2.load(Ordering::Relaxed) {
                    match listener.accept() {
                        Ok((s, addr)) => {
                            // loopback only (the listener is bound there; this is a second check)
                            if !addr.ip().is_loopback()
                                || live.load(Ordering::Relaxed) >= MAX_CONNECTIONS
                            {
                                let _ = s.shutdown(Shutdown::Both);
                                continue;
                            }
                            let _ = s.set_nonblocking(false);
                            if let (Ok(mut list), Ok(copy)) = (socks2.lock(), s.try_clone()) {
                                list.retain(|x| x.peer_addr().is_ok());
                                list.push(copy);
                            }
                            live.fetch_add(1, Ordering::Relaxed);
                            let (token, stop, waiting, next, ask, locked, live) = (
                                token.clone(),
                                stop2.clone(),
                                waiting.clone(),
                                next.clone(),
                                ask.clone(),
                                locked.clone(),
                                live.clone(),
                            );
                            let seen = Seen {
                                authed: authed.clone(),
                                last: seen.clone(),
                                on_conn: on_conn.clone(),
                            };
                            let _ = std::thread::Builder::new().name("mcp-conn".into()).spawn(
                                move || {
                                    serve(
                                        s, &token, &stop, &waiting, &next, &*ask, &*locked, &seen,
                                    );
                                    live.fetch_sub(1, Ordering::Relaxed);
                                },
                            );
                        }
                        Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                            std::thread::sleep(Duration::from_millis(200))
                        }
                        Err(_) => std::thread::sleep(Duration::from_millis(500)),
                    }
                }
            })
            .map_err(|e| e.to_string())?;
        *running = Some(Running { stop, port, socks });
        Ok(port)
    }
    /// Closes the door: no new connections, open ones are shut, waiting calls fail, mcp.json goes.
    pub fn stop(&self) {
        if let Some(r) = self.running.lock().ok().and_then(|mut r| r.take()) {
            r.stop.store(true, Ordering::Relaxed);
            if let Ok(list) = r.socks.lock() {
                for s in list.iter() {
                    let _ = s.shutdown(Shutdown::Both);
                }
            }
        }
        let _ = std::fs::remove_file(self.dir.join(CONFIG_FILE));
        if let Ok(mut w) = self.waiting.lock() {
            for (_, tx) in w.drain() {
                let _ = tx.try_send(Err("Assistants was turned off in Helium.".into()));
            }
        }
    }
    /// The page's answer to a call.
    pub fn answer(&self, call: u64, result: Result<Value, String>) {
        if let Some(tx) = self.waiting.lock().ok().and_then(|mut w| w.remove(&call)) {
            let _ = tx.try_send(result);
        }
    }
    /// Calls still waiting for the page (for tests and the leak check).
    #[cfg_attr(not(feature = "e2e"), allow(dead_code))]
    pub fn waiting(&self) -> usize {
        self.waiting.lock().map(|w| w.len()).unwrap_or(0)
    }
}

/// One line, at most `max` bytes. None at the end of the stream, on a timeout or an over-long line.
fn read_line(r: &mut BufReader<TcpStream>, max: usize) -> Option<String> {
    let mut line = String::new();
    match r.by_ref().take(max as u64 + 1).read_line(&mut line) {
        Ok(n) if n > 0 && n <= max && line.ends_with('\n') => Some(line),
        _ => None,
    }
}

/// What a connection reports about itself: counted while open after the token, and when seen.
struct Seen {
    authed: Arc<AtomicUsize>,
    last: Arc<AtomicU64>,
    on_conn: OnConn,
}
/// Counts one connection for as long as it lives (also when its thread ends on an error path).
struct Counted<'a>(&'a Seen);
impl Drop for Counted<'_> {
    fn drop(&mut self) {
        let n = self
            .0
            .authed
            .fetch_sub(1, Ordering::Relaxed)
            .saturating_sub(1);
        (self.0.on_conn)(n);
    }
}

#[allow(clippy::too_many_arguments)] // one connection's whole context, kept as plain arguments
fn serve(
    s: TcpStream,
    token: &str,
    stop: &AtomicBool,
    waiting: &Waiting,
    next: &AtomicU64,
    ask: &(dyn Fn(u64, &str, &Value) + Send + Sync),
    locked: &(dyn Fn() -> bool + Send + Sync),
    seen: &Seen,
) {
    let Ok(mut w) = s.try_clone() else { return };
    let _ = s.set_read_timeout(Some(Duration::from_secs(5)));
    let mut r = BufReader::new(s);
    // the token first, or nothing
    let hello = read_line(&mut r, 512).and_then(|l| serde_json::from_str::<Value>(&l).ok());
    let given = hello
        .as_ref()
        .and_then(|v| v.get("token"))
        .and_then(Value::as_str)
        .unwrap_or("");
    if !same_token(given, token) {
        let _ = w.shutdown(Shutdown::Both);
        return;
    }
    let n = seen.authed.fetch_add(1, Ordering::Relaxed) + 1;
    seen.last.store(now_ms(), Ordering::Relaxed);
    (seen.on_conn)(n);
    let _counted = Counted(seen);
    let _ = r.get_ref().set_read_timeout(Some(POLL));
    let mut idle = Duration::ZERO;
    while !stop.load(Ordering::Relaxed) {
        // wait for a request, looking at `stop` every POLL
        match r.fill_buf() {
            Ok([]) => break,
            Ok(_) => idle = Duration::ZERO,
            Err(e)
                if matches!(
                    e.kind(),
                    std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut
                ) =>
            {
                idle += POLL;
                if idle >= IDLE {
                    break;
                }
                continue;
            }
            Err(_) => break,
        }
        let Some(line) = read_line(&mut r, MAX_LINE) else {
            break;
        };
        seen.last.store(now_ms(), Ordering::Relaxed);
        let Ok(req) = serde_json::from_str::<Value>(&line) else {
            break;
        };
        let id = req.get("id").cloned().unwrap_or(Value::Null);
        let tool = req.get("tool").and_then(Value::as_str).unwrap_or("");
        let args = req.get("args").cloned().unwrap_or_else(|| json!({}));
        let result = if !tool_name_ok(tool) || !args.is_object() {
            Err("That is not a request Helium understands.".to_string())
        } else if locked() {
            Err("Helium Workspace is locked. Unlock it in Helium first.".to_string())
        } else {
            let call = next.fetch_add(1, Ordering::Relaxed);
            let (tx, rx) = sync_channel(1);
            if let Ok(mut m) = waiting.lock() {
                m.insert(call, tx);
            }
            ask(call, tool, &args);
            let got = rx.recv_timeout(ANSWER_TIMEOUT).unwrap_or_else(|_| {
                Err("Helium did not answer in time (a question may be waiting in Helium).".into())
            });
            if let Ok(mut m) = waiting.lock() {
                m.remove(&call);
            }
            got
        };
        let mut out = match result {
            Ok(v) => json!({ "id": id, "ok": true, "result": v }).to_string(),
            Err(e) => json!({ "id": id, "ok": false, "error": e }).to_string(),
        };
        if out.len() > MAX_ANSWER {
            out = json!({ "id": id, "ok": false, "error": "That answer is too large. Ask for less (a shorter range, or a query)." }).to_string();
        }
        if writeln!(w, "{out}").and_then(|_| w.flush()).is_err() {
            break;
        }
    }
    let _ = w.shutdown(Shutdown::Both);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("helium-door-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }
    fn config(d: &Path) -> (u16, String) {
        let v: Value =
            serde_json::from_str(&std::fs::read_to_string(d.join(CONFIG_FILE)).unwrap()).unwrap();
        (
            v["port"].as_u64().unwrap() as u16,
            v["token"].as_str().unwrap().to_string(),
        )
    }
    fn talk(port: u16, lines: &[String]) -> Vec<String> {
        let s = TcpStream::connect(("127.0.0.1", port)).unwrap();
        s.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
        let mut w = s.try_clone().unwrap();
        let mut r = BufReader::new(s);
        let mut out = Vec::new();
        for (i, l) in lines.iter().enumerate() {
            if writeln!(w, "{l}").is_err() {
                break;
            }
            if i == 0 {
                continue; // the token line gets no answer
            }
            let mut a = String::new();
            if r.read_line(&mut a).unwrap_or(0) == 0 {
                break;
            }
            out.push(a.trim().to_string());
        }
        out
    }

    #[test]
    fn tokens_and_tool_names() {
        assert!(
            same_token("abc", "abc")
                && !same_token("abc", "abd")
                && !same_token("abc", "abcd")
                && !same_token("", "x")
        );
        for ok in ["list_events", "helium_overview", "add_task"] {
            assert!(tool_name_ok(ok), "{ok}");
        }
        for bad in [
            "",
            "List",
            "a b",
            "../x",
            "add-task",
            "x;y",
            &"a".repeat(41),
        ] {
            assert!(!tool_name_ok(bad), "{bad}");
        }
    }

    #[test]
    fn the_door_answers_only_with_the_token_and_only_while_open() {
        let d = temp("door");
        let door = Arc::new(Door::new(&d));
        assert!(door.port().is_none() && !d.join(CONFIG_FILE).exists());
        let answerer = door.clone();
        let locked = Arc::new(AtomicBool::new(false));
        let l2 = locked.clone();
        let port = door
            .start(
                move |call, tool, args| {
                    // the page: answers from another thread, as mcp_answer does
                    let (a, tool, args) = (answerer.clone(), tool.to_string(), args.clone());
                    std::thread::spawn(move || {
                        a.answer(
                            call,
                            if tool == "add_task" {
                                Err("denied".into())
                            } else {
                                Ok(json!({ "tool": tool, "args": args }))
                            },
                        )
                    });
                },
                move || l2.load(Ordering::Relaxed),
                Arc::new(|_| {}),
            )
            .unwrap();
        let (p, token) = config(&d);
        assert_eq!(p, port);
        assert_eq!(token.len(), 64);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(
                std::fs::metadata(d.join(CONFIG_FILE))
                    .unwrap()
                    .permissions()
                    .mode()
                    & 0o777,
                0o600
            );
        }
        // the wrong token: closed, no answer
        let none = talk(
            port,
            &[
                json!({ "token": "0".repeat(64) }).to_string(),
                json!({ "id": 1, "tool": "list_tasks", "args": {} }).to_string(),
            ],
        );
        assert!(none.is_empty(), "{none:?}");
        // the right one
        let got = talk(
            port,
            &[
                json!({ "token": token }).to_string(),
                json!({ "id": 1, "tool": "list_tasks", "args": { "open_only": true } }).to_string(),
                json!({ "id": 2, "tool": "add_task", "args": { "title": "x" } }).to_string(),
                json!({ "id": 3, "tool": "rm -rf", "args": {} }).to_string(),
                json!({ "id": 4, "tool": "list_tasks", "args": [1] }).to_string(),
            ],
        );
        let v: Vec<Value> = got
            .iter()
            .map(|l| serde_json::from_str(l).unwrap())
            .collect();
        assert_eq!(
            v[0],
            json!({ "id": 1, "ok": true, "result": { "tool": "list_tasks", "args": { "open_only": true } } })
        );
        assert_eq!(v[1], json!({ "id": 2, "ok": false, "error": "denied" }));
        assert_eq!(
            v[2]["ok"], false,
            "a name that is not a tool name never reaches the page"
        );
        assert_eq!(v[3]["ok"], false, "arguments must be an object");
        // locked: refused without asking the page
        locked.store(true, Ordering::Relaxed);
        let l = talk(
            port,
            &[
                json!({ "token": token }).to_string(),
                json!({ "id": 5, "tool": "list_tasks", "args": {} }).to_string(),
            ],
        );
        assert!(l[0].contains("locked"), "{l:?}");
        locked.store(false, Ordering::Relaxed);
        assert_eq!(door.waiting(), 0, "nothing left waiting");
        std::thread::sleep(Duration::from_millis(300));
        assert_eq!(
            door.connected(),
            0,
            "closed connections are no longer counted"
        );
        assert!(door.last_seen() > 0, "the last visit is remembered");
        // closed: the file goes, the port stops answering, and opening again makes a new token
        door.stop();
        assert!(!d.join(CONFIG_FILE).exists() && door.port().is_none());
        std::thread::sleep(Duration::from_millis(400));
        assert!(
            TcpStream::connect(("127.0.0.1", port)).is_err(),
            "nothing listens after stop"
        );
        let port2 = door
            .start(|_, _, _| {}, || false, Arc::new(|_| {}))
            .unwrap();
        let (_, token2) = config(&d);
        assert_ne!(token, token2);
        assert!(port2 > 0);
        door.stop();
        let _ = std::fs::remove_dir_all(&d);
    }
}
