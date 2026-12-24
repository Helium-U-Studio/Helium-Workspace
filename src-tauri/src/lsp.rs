//! 2.9 item 25: language servers for Library › Code (Luau, Rust, Python; JavaScript and
//! TypeScript use the code editor's own checker and need nothing here).
//!
//! Helium finds the server itself (never a path from the page), starts it with a fixed argument
//! list and no shell, in the folder being edited, and passes LSP messages between its stdin/stdout
//! and the page: `lsp-msg` events out, `lsp_send` in. Rust frames the messages
//! (`Content-Length`), so the page deals in JSON only.
//!
//! - Luau: `luau-lsp` ships with Helium (pinned 1.71.0, scripts/fetch-luau-lsp.sh), with the Roblox
//!   type definitions (PluginSecurity level), so it works offline.
//! - Rust: `rust-analyzer` if it is installed (on PATH, or rustup's in ~/.cargo/bin). It runs the
//!   project's build scripts and proc macros, as it does in VS Code; the page says so.
//! - Python: `pyright-langserver --stdio` (run with Node, so no `.cmd` file and no shell on Windows)
//!   or `pylsp`, if installed.
//!
//! Threads: each server has a reader thread (stdout to events) and a drain thread (stderr, kept as
//! the last few lines for errors); one reaper thread stops servers unused for 10 minutes. The map
//! of servers is behind one mutex, never held while writing to a server or emitting.

use std::collections::{HashMap, VecDeque};
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

/// Servers running at once (one per language and folder).
pub const MAX_SERVERS: usize = 4;
/// A server not used for this long is stopped (the page starts it again when needed).
pub const IDLE: Duration = Duration::from_secs(10 * 60);
/// The largest LSP message passed either way.
pub const MAX_MESSAGE: usize = 16 << 20;
/// Lines of a server's error output kept, for the message when it fails to start.
const ERR_LINES: usize = 20;
/// How long the end of a server waits for its last error lines.
const END_GRACE: Duration = Duration::from_millis(150);
/// How often the reaper looks.
const REAP_EVERY: Duration = Duration::from_secs(30);
/// The Luau definitions file shipped beside luau-lsp.
pub const LUAU_DEFS: &str = "globalTypes.PluginSecurity.d.luau";
/// The folder's address as the page knows it (web/lsp.js ROOT, without its last slash). Rust
/// swaps it for the real one, so no path on this computer reaches the page.
pub const VIRTUAL_ROOT: &str = "file:///helium-root";

/// A folder as a `file:` address: forward slashes, everything but letters, digits and `-._~/:`
/// percent-encoded, no slash at the end. Windows' `\\?\` prefix is dropped.
pub fn dir_uri(p: &Path) -> String {
    let mut s = p.to_string_lossy().replace('\\', "/");
    if let Some(rest) = s.strip_prefix("//?/UNC/") {
        s = format!("//{rest}");
    } else if let Some(rest) = s.strip_prefix("//?/") {
        s = rest.to_string();
    }
    let s = s.trim_end_matches('/');
    let mut out = String::from(if s.starts_with("//") {
        "file:"
    } else if s.starts_with('/') {
        "file://"
    } else {
        "file:///"
    });
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' | b'/' | b':' => {
                out.push(b as char)
            }
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}
/// An address in one spelling: escapes decoded, the drive letter in lower case (and on Windows,
/// where names ignore case, all of it). Two spellings of one folder give the same answer.
fn canon(uri: &str) -> String {
    let b = uri.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        let hex = |c: u8| (c as char).to_digit(16);
        if b[i] == b'%' && i + 2 < b.len() {
            if let (Some(h), Some(l)) = (hex(b[i + 1]), hex(b[i + 2])) {
                out.push((h * 16 + l) as u8);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    let s = String::from_utf8_lossy(&out).into_owned();
    if cfg!(windows) {
        return s.to_lowercase();
    }
    let mut c: Vec<char> = s.chars().collect();
    if c.len() > 9 && s.starts_with("file:///") && c[8].is_ascii_alphabetic() && c[9] == ':' {
        c[8] = c[8].to_ascii_lowercase();
    }
    c.into_iter().collect()
}
/// Characters that end an address inside a message (JSON strings, markdown links, text).
fn ends_address(ch: char) -> bool {
    matches!(
        ch,
        '"' | '\\' | ' ' | '\n' | '\r' | '\t' | ')' | '(' | '<' | '>' | ']' | '[' | '\'' | '`'
    )
}
/// What a plain path to the folder (not an address) becomes in a message for the page.
pub const PLAIN_ROOT: &str = "[code folder]";
/// The ways the folder's plain path can appear in a JSON message: as it is, with forward
/// slashes, with JSON's doubled backslashes, the drive letter in either case. Longest first.
pub fn plain_forms(root: &Path) -> Vec<String> {
    let mut base = root.to_string_lossy().into_owned();
    if let Some(rest) = base.strip_prefix(r"\\?\") {
        base = rest.to_string();
    }
    let base = base.trim_end_matches(['/', '\\']).to_string();
    let mut v = Vec::new();
    for b in [
        base.clone(),
        base.replace('\\', "/"),
        base.replace('\\', "\\\\"),
    ] {
        let mut c: Vec<char> = b.chars().collect();
        v.push(b.clone());
        if c.len() > 1 && c[0].is_ascii_alphabetic() && c[1] == ':' {
            c[0] = if c[0].is_ascii_uppercase() {
                c[0].to_ascii_lowercase()
            } else {
                c[0].to_ascii_uppercase()
            };
            v.push(c.into_iter().collect());
        }
    }
    v.retain(|x| x.len() > 1); // never "/"
    v.sort();
    v.dedup();
    v.sort_by_key(|x| std::cmp::Reverse(x.len()));
    v
}
/// The folder's plain path, in a message for the page, as PLAIN_ROOT.
pub fn hide_plain(msg: &str, forms: &[String]) -> String {
    let mut m = msg.to_string();
    for f in forms {
        if m.contains(f.as_str()) {
            m = m.replace(f.as_str(), PLAIN_ROOT);
        }
    }
    m
}
/// A message from the page, with the real folder in place of the virtual one.
pub fn to_real(msg: &str, real: &str) -> String {
    msg.replace(VIRTUAL_ROOT, real)
}
/// A message from the server, with the virtual folder in place of the real one, however the
/// server spelt it (`root` is `canon` of the real address). Other places are left as they are.
pub fn to_virtual(msg: &str, root: &str) -> String {
    if !msg.contains("file:") {
        return msg.to_string();
    }
    let mut out = String::with_capacity(msg.len());
    let mut rest = msg;
    while let Some(at) = rest.find("file:") {
        out.push_str(&rest[..at]);
        let tail = &rest[at..];
        let end = tail.find(ends_address).unwrap_or(tail.len());
        let uri = &tail[..end];
        // the longest run of whole folders that is the root
        let mut cut = None;
        for (i, _) in uri
            .match_indices('/')
            .chain(std::iter::once((uri.len(), "")))
        {
            if i > 0 && canon(&uri[..i]) == root {
                cut = Some(i);
            }
        }
        match cut {
            Some(i) => {
                out.push_str(VIRTUAL_ROOT);
                out.push_str(&uri[i..]);
            }
            None => out.push_str(uri),
        }
        rest = &tail[end..];
    }
    out.push_str(rest);
    out
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Lang {
    Luau,
    Rust,
    Python,
}

impl Lang {
    pub fn parse(s: &str) -> Option<Lang> {
        match s {
            "luau" => Some(Lang::Luau),
            "rust" => Some(Lang::Rust),
            "python" => Some(Lang::Python),
            _ => None,
        }
    }
    pub fn name(self) -> &'static str {
        match self {
            Lang::Luau => "Luau",
            Lang::Rust => "Rust",
            Lang::Python => "Python",
        }
    }
}

/// A server found on this computer: what to start, and anything the page should say about it.
#[derive(Debug, Clone)]
pub struct Found {
    pub program: PathBuf,
    pub args: Vec<String>,
    pub note: &'static str,
}

const EXE: &str = if cfg!(windows) { ".exe" } else { "" };

/// The folders on PATH.
fn path_dirs() -> Vec<PathBuf> {
    std::env::var_os("PATH")
        .map(|p| std::env::split_paths(&p).collect())
        .unwrap_or_default()
}
/// A program by name on PATH, or in the extra folders given; on Windows only an `.exe`.
pub(crate) fn find_program(name: &str, extra: &[PathBuf]) -> Option<PathBuf> {
    path_dirs()
        .into_iter()
        .chain(extra.iter().cloned())
        .map(|d| d.join(format!("{name}{EXE}")))
        .find(|p| p.is_file())
}
pub(crate) fn home() -> Option<PathBuf> {
    std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from)
}

/// Finds the server for `lang`. `resources` is where Helium's own files are (luau-lsp).
pub fn find(lang: Lang, resources: &Path) -> Result<Found, String> {
    match lang {
        Lang::Luau => {
            #[cfg(feature = "e2e")]
            if let Ok(p) = std::env::var("CAL_TEST_LUAU_LSP") {
                // src-tauri/lsp/<platform>/luau-lsp: the definitions are one folder up
                let p = PathBuf::from(p);
                let defs = p
                    .parent()
                    .and_then(Path::parent)
                    .map(|d| d.join(LUAU_DEFS))
                    .unwrap_or_default();
                return Ok(Found {
                    program: p,
                    args: luau_args(&defs),
                    note: "",
                });
            }
            let dir = resources.join("lsp");
            let program = dir.join(format!("luau-lsp{EXE}"));
            if !program.is_file() {
                return Err("The Luau language server is missing from this copy of Helium.".into());
            }
            Ok(Found {
                program,
                args: luau_args(&dir.join(LUAU_DEFS)),
                note: "",
            })
        }
        Lang::Rust => {
            let cargo_bin = home()
                .map(|h| h.join(".cargo").join("bin"))
                .into_iter()
                .collect::<Vec<_>>();
            let program = find_program("rust-analyzer", &cargo_bin).ok_or(
                "rust-analyzer is not installed. Install it with: rustup component add rust-analyzer",
            )?;
            Ok(Found { program, args: vec![], note: "rust-analyzer runs this project's build scripts and macros, as it does in VS Code." })
        }
        Lang::Python => {
            if let Some(f) = find_pyright() {
                return Ok(f);
            }
            // pip's pyright makes a real program (an .exe on Windows), unlike npm's .cmd
            if let Some(program) = find_program("pyright-langserver", &[]) {
                return Ok(Found {
                    program,
                    args: vec!["--stdio".into()],
                    note: "",
                });
            }
            let program = find_program("pylsp", &[]).ok_or(
                "No Python language server is installed. Install one with: npm install -g pyright (or pip install python-lsp-server)",
            )?;
            Ok(Found {
                program,
                args: vec![],
                note: "",
            })
        }
    }
}
fn luau_args(defs: &Path) -> Vec<String> {
    let mut a = vec!["lsp".to_string()];
    if defs.is_file() {
        a.push(format!("--definitions:@roblox={}", defs.display()));
    }
    a
}
/// pyright, run with Node: on Windows npm installs a `.cmd` file, which would need a shell.
fn find_pyright() -> Option<Found> {
    let node = find_program("node", &[]).or_else(|| {
        cfg!(windows)
            .then(|| {
                std::env::var_os("ProgramFiles")
                    .map(|p| PathBuf::from(p).join("nodejs").join("node.exe"))
            })
            .flatten()
            .filter(|p| p.is_file())
    })?;
    let mut roots: Vec<PathBuf> = Vec::new();
    if cfg!(windows) {
        if let Some(a) = std::env::var_os("APPDATA") {
            roots.push(PathBuf::from(a).join("npm").join("node_modules"));
        }
    } else {
        for d in [
            "/usr/local/lib/node_modules",
            "/usr/lib/node_modules",
            "/opt/homebrew/lib/node_modules",
        ] {
            roots.push(PathBuf::from(d));
        }
        if let Some(h) = home() {
            roots.push(h.join(".npm-global").join("lib").join("node_modules"));
        }
    }
    let js = roots
        .into_iter()
        .map(|r| r.join("pyright").join("langserver.index.js"))
        .find(|p| p.is_file())?;
    Some(Found {
        program: node,
        args: vec![js.display().to_string(), "--stdio".into()],
        note: "",
    })
}

/// One running server.
struct Server {
    lang: Lang,
    root: PathBuf,
    /// the root's real address, for messages going in
    real: String,
    child: Child,
    stdin: ChildStdin,
    used: Instant,
}

/// The running servers (in AppState).
#[derive(Default)]
pub struct Servers {
    map: Mutex<HashMap<u32, Server>>,
    next: Mutex<u32>,
    errors: Arc<Mutex<HashMap<u32, VecDeque<String>>>>,
    reaper: Mutex<bool>,
}

/// Reads one LSP message (headers, then `Content-Length` bytes). None at the end of the stream
/// or on a broken or oversized message.
pub fn read_message(r: &mut impl BufRead) -> Option<String> {
    let mut len: Option<usize> = None;
    loop {
        let mut line = String::new();
        if r.read_line(&mut line).ok()? == 0 {
            return None;
        }
        let line = line.trim_end();
        if line.is_empty() {
            break;
        }
        if let Some(v) = line.strip_prefix("Content-Length:") {
            len = v.trim().parse().ok();
        }
    }
    let len = len.filter(|&n| n <= MAX_MESSAGE)?;
    let mut buf = vec![0u8; len];
    r.read_exact(&mut buf).ok()?;
    String::from_utf8(buf).ok()
}
/// One LSP message, framed.
pub fn frame(msg: &str) -> Vec<u8> {
    let mut out = format!("Content-Length: {}\r\n\r\n", msg.len()).into_bytes();
    out.extend_from_slice(msg.as_bytes());
    out
}

impl Servers {
    /// Starts a server for `lang` in `root` (or returns the one already running there). `emit` gets
    /// every message the server sends, and `None` when it ends.
    pub fn start(
        &self,
        lang: Lang,
        root: &Path,
        found: Found,
        emit: impl Fn(u32, Option<String>) + Send + 'static,
    ) -> Result<u32, String> {
        let mut map = self.map.lock().map_err(|e| e.to_string())?;
        if let Some((id, s)) = map
            .iter_mut()
            .find(|(_, s)| s.lang == lang && s.root == root)
        {
            s.used = Instant::now();
            return Ok(*id);
        }
        if map.len() >= MAX_SERVERS {
            return Err(format!(
                "{MAX_SERVERS} language servers are running. Close a Code folder first."
            ));
        }
        let mut cmd = Command::new(&found.program);
        cmd.args(&found.args)
            .current_dir(root)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }
        let mut child = cmd
            .spawn()
            .map_err(|e| format!("The {} language server could not start: {e}", lang.name()))?;
        let stdin = child
            .stdin
            .take()
            .ok_or("No input to the language server.")?;
        let stdout = child
            .stdout
            .take()
            .ok_or("No output from the language server.")?;
        let stderr = child.stderr.take();
        let id = {
            let mut n = self.next.lock().map_err(|e| e.to_string())?;
            *n = n.wrapping_add(1).max(1);
            *n
        };
        let real = dir_uri(root);
        let names = canon(&real);
        let plain = plain_forms(root);
        std::thread::Builder::new()
            .name(format!("lsp-{id}-out"))
            .spawn(move || {
                let mut r = BufReader::new(stdout);
                while let Some(m) = read_message(&mut r) {
                    emit(id, Some(hide_plain(&to_virtual(&m, &names), &plain)));
                }
                // a server that failed writes its reason just before it goes: let that arrive
                std::thread::sleep(END_GRACE);
                emit(id, None);
            })
            .map_err(|e| e.to_string())?;
        if let Ok(mut e) = self.errors.lock() {
            e.insert(id, VecDeque::new());
        }
        if let Some(err) = stderr {
            let errors = self.errors.clone();
            let _ = std::thread::Builder::new()
                .name(format!("lsp-{id}-err"))
                .spawn(move || {
                    for line in BufReader::new(err).lines().map_while(Result::ok) {
                        // only while the server is Helium's: once stopped, its entry is gone
                        if let Some(q) = errors.lock().ok().as_mut().and_then(|e| e.get_mut(&id)) {
                            if q.len() >= ERR_LINES {
                                q.pop_front();
                            }
                            q.push_back(line.chars().take(300).collect());
                        }
                    }
                });
        }
        map.insert(
            id,
            Server {
                lang,
                root: root.to_path_buf(),
                real,
                child,
                stdin,
                used: Instant::now(),
            },
        );
        Ok(id)
    }

    /// Sends one message (JSON text) to a server.
    pub fn send(&self, id: u32, msg: &str) -> Result<(), String> {
        if msg.len() > MAX_MESSAGE {
            return Err("That message is too large for the language server.".into());
        }
        let mut map = self.map.lock().map_err(|e| e.to_string())?;
        let s = map
            .get_mut(&id)
            .ok_or("That language server has stopped.")?;
        s.used = Instant::now();
        let msg = to_real(msg, &s.real);
        s.stdin
            .write_all(&frame(&msg))
            .and_then(|_| s.stdin.flush())
            .map_err(|e| format!("The language server stopped: {e}"))
    }

    /// Stops a server (it is killed; LSP shutdown is the page's to send first if it wants). Its
    /// error lines go too, so the page is not told of a failure when Helium stopped it.
    pub fn stop(&self, id: u32) {
        let s = self.map.lock().ok().and_then(|mut m| m.remove(&id));
        if let Some(mut s) = s {
            let _ = s.child.kill();
            let _ = s.child.wait();
        }
        if let Ok(mut e) = self.errors.lock() {
            e.remove(&id);
        }
    }
    pub fn stop_all(&self) {
        let ids: Vec<u32> = self
            .map
            .lock()
            .map(|m| m.keys().copied().collect())
            .unwrap_or_default();
        for id in ids {
            self.stop(id);
        }
    }
    /// The last lines a server wrote to its error output.
    pub fn errors(&self, id: u32) -> String {
        self.errors
            .lock()
            .ok()
            .and_then(|e| {
                e.get(&id)
                    .map(|q| q.iter().cloned().collect::<Vec<_>>().join("\n"))
            })
            .unwrap_or_default()
    }
    /// How many are running.
    #[cfg_attr(not(feature = "e2e"), allow(dead_code))]
    pub fn count(&self) -> usize {
        self.map.lock().map(|m| m.len()).unwrap_or(0)
    }
    /// Stops servers not used for IDLE; started once. It holds only a Weak, so it ends with the app.
    pub fn start_reaper(self: &Arc<Self>) {
        if let Ok(mut started) = self.reaper.lock() {
            if *started {
                return;
            }
            *started = true;
        }
        let me = Arc::downgrade(self); // the reaper does not keep the servers alive
        let _ = std::thread::Builder::new()
            .name("lsp-reaper".into())
            .spawn(move || loop {
                std::thread::sleep(REAP_EVERY);
                let Some(s) = me.upgrade() else { return };
                let idle: Vec<u32> = s
                    .map
                    .lock()
                    .map(|m| {
                        m.iter()
                            .filter(|(_, v)| v.used.elapsed() > IDLE)
                            .map(|(k, _)| *k)
                            .collect()
                    })
                    .unwrap_or_default();
                for id in idle {
                    s.stop(id); // its reader thread then tells the page it ended
                }
            });
    }
}

/// A server's last error lines, in words for the page: rustup's stand-in for a missing
/// rust-analyzer says so plainly.
pub fn friendly_error(lang: Lang, err: &str) -> String {
    if lang == Lang::Rust && err.contains("Unknown binary 'rust-analyzer") {
        return "rust-analyzer is not installed. Install it with: rustup component add rust-analyzer".into();
    }
    err.lines()
        .rev()
        .find(|l| !l.trim().is_empty())
        .unwrap_or("")
        .chars()
        .take(300)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn messages_are_framed_and_read_back() {
        let a = r#"{"jsonrpc":"2.0","id":1,"method":"initialize"}"#;
        let b = r#"{"jsonrpc":"2.0","method":"x","params":{"t":"é"}}"#;
        let mut wire = frame(a);
        wire.extend(b"Content-Type: application/vscode-jsonrpc; charset=utf-8\r\n");
        wire.extend(frame(b));
        let mut r = BufReader::new(&wire[..]);
        assert_eq!(read_message(&mut r).as_deref(), Some(a));
        assert_eq!(
            read_message(&mut r).as_deref(),
            Some(b),
            "an extra header is skipped, a multi-byte character counted in bytes"
        );
        assert_eq!(read_message(&mut r), None, "the end");
        let big = format!("Content-Length: {}\r\n\r\n", MAX_MESSAGE + 1);
        assert_eq!(
            read_message(&mut BufReader::new(big.as_bytes())),
            None,
            "too large"
        );
        assert_eq!(
            read_message(&mut BufReader::new(&b"Content-Length: 10\r\n\r\nabc"[..])),
            None,
            "cut short"
        );
    }

    #[test]
    fn folders_become_addresses_and_the_page_sees_only_the_virtual_one() {
        assert_eq!(
            dir_uri(Path::new("/home/ana/My Code/")),
            "file:///home/ana/My%20Code"
        );
        assert_eq!(
            dir_uri(Path::new(r"\\?\C:\Users\Ana\code")),
            "file:///C:/Users/Ana/code"
        );
        assert_eq!(
            dir_uri(Path::new(r"C:\Users\Ana\Mé")),
            "file:///C:/Users/Ana/M%C3%A9"
        );
        assert_eq!(
            dir_uri(Path::new(r"\\?\UNC\nas\share\x")),
            "file://nas/share/x"
        );
        let real = "file:///C:/Users/Ana/M%C3%A9";
        let names = canon(real);
        for spelt in [
            "file:///c%3A/Users/Ana/M%c3%a9/a.luau",
            "file:///C:/Users/Ana/M%C3%A9/a.luau",
            "file:///c:/Users/Ana/M%C3%A9/a.luau",
        ] {
            let out = to_virtual(&format!(r#"{{"uri":"{spelt}"}}"#), &names);
            assert_eq!(out, r#"{"uri":"file:///helium-root/a.luau"}"#, "{spelt}");
        }
        assert_eq!(
            to_real(
                r#"{"rootUri":"file:///helium-root","uri":"file:///helium-root/x.rs"}"#,
                real
            ),
            format!(r#"{{"rootUri":"{real}","uri":"{real}/x.rs"}}"#)
        );
        let unix = canon("file:///home/a");
        assert_eq!(
            to_virtual("[x](file:///home/a/b.py#L3) file:///home/ab/c.py", &unix),
            "[x](file:///helium-root/b.py#L3) file:///home/ab/c.py",
            "a link, and a sibling folder with a longer name"
        );
        assert_eq!(
            to_virtual("{\"rootUri\":\"file:///home/a\"}", &unix),
            "{\"rootUri\":\"file:///helium-root\"}",
            "the folder itself"
        );
        assert_eq!(
            to_virtual("file:///home/a/b.py and file:///usr/lib/x.py", &unix),
            "file:///helium-root/b.py and file:///usr/lib/x.py",
            "other places are left as they are"
        );
    }

    /// A real luau-lsp (the test run's, from scripts/fetch-luau-lsp.sh linux): it starts in the
    /// folder, answers initialize through the virtual folder, reports a type error, and stops.
    #[test]
    fn a_real_luau_server_round_trip() {
        let Some(exe) = std::env::var_os("CAL_TEST_LUAU_LSP")
            .map(PathBuf::from)
            .or_else(|| {
                let p = Path::new(env!("CARGO_MANIFEST_DIR")).join("lsp/linux/luau-lsp");
                (cfg!(target_os = "linux") && p.is_file()).then_some(p)
            })
        else {
            eprintln!("no luau-lsp here: skipped");
            return;
        };
        let dir = std::env::temp_dir().join(format!("helium-lsp-real-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let servers = Servers::default();
        let (tx, rx) = std::sync::mpsc::channel::<Option<String>>();
        let tx = Mutex::new(tx);
        let defs = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("lsp")
            .join(LUAU_DEFS);
        let found = Found {
            program: exe,
            args: luau_args(&defs),
            note: "",
        };
        let id = servers
            .start(Lang::Luau, &dir, found, move |_, m| {
                let _ = tx.lock().unwrap().send(m);
            })
            .unwrap();
        assert_eq!(
            servers
                .start(
                    Lang::Luau,
                    &dir,
                    Found {
                        program: "nothing".into(),
                        args: vec![],
                        note: ""
                    },
                    |_, _| {}
                )
                .unwrap(),
            id,
            "one per language and folder"
        );
        servers.send(id, r#"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"processId":null,"rootUri":"file:///helium-root","capabilities":{}}}"#).unwrap();
        servers
            .send(
                id,
                r#"{"jsonrpc":"2.0","method":"initialized","params":{}}"#,
            )
            .unwrap();
        servers.send(id, r#"{"jsonrpc":"2.0","method":"textDocument/didOpen","params":{"textDocument":{"uri":"file:///helium-root/a.luau","languageId":"luau","version":1,"text":"--!strict\nlocal x: number = \"s\"\n"}}}"#).unwrap();
        let (mut inited, mut diag) = (false, false);
        let until = Instant::now() + Duration::from_secs(20);
        while Instant::now() < until && !(inited && diag) {
            let Ok(Some(m)) = rx.recv_timeout(Duration::from_millis(500)) else {
                continue;
            };
            assert!(
                !m.contains(&dir.display().to_string()),
                "the real folder reached the page: {m}"
            );
            inited |= m.contains(r#""id":1"#) && m.contains("capabilities");
            diag |= m.contains("file:///helium-root/a.luau")
                && m.contains("Expected this to be 'number'");
        }
        assert!(inited && diag, "initialize {inited}, type error {diag}");
        servers.stop(id);
        assert_eq!(servers.count(), 0);
        let mut ended = false;
        while let Ok(m) = rx.recv_timeout(Duration::from_secs(5)) {
            if m.is_none() {
                ended = true;
                break;
            }
        }
        assert!(ended, "the reader saw the end");
        assert!(
            servers.send(id, "{}").is_err(),
            "a stopped server takes nothing"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn plain_paths_are_hidden_too() {
        let f = plain_forms(Path::new(r"C:\Users\Ana\code"));
        let m = r#"{"message":"No include entries specified; assuming C:\\Users\\Ana\\code and c:/Users/Ana/code/x.py"}"#;
        assert_eq!(
            hide_plain(m, &f),
            r#"{"message":"No include entries specified; assuming [code folder] and [code folder]/x.py"}"#
        );
        let u = plain_forms(Path::new("/tmp/e2e/data/code/"));
        assert_eq!(
            hide_plain("assuming /tmp/e2e/data/code", &u),
            "assuming [code folder]"
        );
        assert!(
            plain_forms(Path::new("/")).is_empty(),
            "the root of the disk is never replaced"
        );
    }

    #[test]
    fn errors_in_words() {
        assert!(friendly_error(
            Lang::Rust,
            "error: Unknown binary 'rust-analyzer' in official toolchain 'stable'"
        )
        .contains("rustup component add"));
        assert_eq!(
            friendly_error(Lang::Python, "a\nlast line\n\n"),
            "last line"
        );
        assert_eq!(friendly_error(Lang::Luau, ""), "");
    }

    #[test]
    fn languages_by_name_only() {
        assert_eq!(Lang::parse("luau"), Some(Lang::Luau));
        assert_eq!(Lang::parse("rust"), Some(Lang::Rust));
        assert_eq!(Lang::parse("python"), Some(Lang::Python));
        for bad in ["", "Luau", "sh", "../luau", "javascript"] {
            assert_eq!(Lang::parse(bad), None, "{bad}");
        }
    }

    #[test]
    fn luau_is_missing_says_so_and_definitions_are_passed_when_there() {
        let dir = std::env::temp_dir().join(format!("helium-lsp-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("lsp")).unwrap();
        if std::env::var_os("CAL_TEST_LUAU_LSP").is_none() {
            assert!(find(Lang::Luau, &dir).is_err());
        }
        std::fs::write(dir.join("lsp").join(LUAU_DEFS), b"-- types").unwrap();
        let a = luau_args(&dir.join("lsp").join(LUAU_DEFS));
        assert_eq!(a[0], "lsp");
        assert!(a[1].starts_with("--definitions:@roblox=") && a[1].ends_with(LUAU_DEFS));
        assert_eq!(
            luau_args(&dir.join("none")).len(),
            1,
            "no definitions file: none passed"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }
}
