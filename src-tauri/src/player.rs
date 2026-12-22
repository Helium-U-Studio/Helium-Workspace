//! The YouTube player in a process of its own.
//!
//! Why: when someone shares the Helium Workspace window on Discord, Discord records the sound of
//! that program and every program it started. YouTube plays inside the window's web view, which
//! Helium starts, so the music went out with the share. Here the player runs as a second copy of
//! this program that Helium does not start itself: on Windows it is opened through the Windows
//! shell (`explorer.exe`), so the shell is its parent. Its web view uses its own data folder, so
//! it also gets a browser process of its own rather than sharing Helium's.
//!
//! The two copies talk over one local connection (127.0.0.1 only, a random port, a random
//! 32-byte token checked first), one JSON message per line:
//! - Helium -> player: `{ kind: "load", src }`, `{ kind: "post", data }`, `{ kind: "stop" }`,
//!   `{ kind: "show" }`, `{ kind: "ping" }`, `{ kind: "quit" }`, and (2.9 Stream privacy)
//!   `{ kind: "hide" }` / `{ kind: "unhide" }`.
//! - player -> Helium: `{ kind: "ready" }`, `{ kind: "msg", origin, data }` (what YouTube's
//!   player said), `{ kind: "closed" }`, `{ kind: "pong" }`.
//!
//! Threads: Helium has one thread accepting the connection and one reading it; the player has one
//! reading thread. Both end when the connection closes. The player quits when Helium does.
//! Nothing here touches the network beyond the loopback address.

use serde_json::{json, Value};
use std::{
    io::{BufRead, BufReader, Read, Write},
    net::{Shutdown, TcpListener, TcpStream},
    path::PathBuf,
    sync::Mutex,
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager};

/// Set when Stream privacy hid the player window, so turning Private off shows it only then.
static HIDDEN_FOR_PRIVACY: std::sync::atomic::AtomicBool =
    std::sync::atomic::AtomicBool::new(false);

/// The command-line switch that starts the player (macOS and Linux; Windows uses the request file).
pub const ARG: &str = "--helium-player";
const REQUEST_FILE: &str = "helium-player-request.json";
/// A request file older than this is left alone: it is from a start that failed.
const REQUEST_FRESH: Duration = Duration::from_secs(20);
/// The token the player must send first, and how long Helium waits for it.
const HELLO_WAIT: Duration = Duration::from_secs(5);
/// One message at most this long (YouTube's player reports are a few kilobytes).
const MAX_LINE: u64 = 1024 * 1024;
const PLAYER_LABEL: &str = "player";
const PLAYER_SIZE: (f64, f64) = (440.0, 290.0);

fn request_path() -> PathBuf {
    std::env::temp_dir().join(REQUEST_FILE)
}

fn random_token() -> Result<String, String> {
    let mut b = [0u8; 32];
    getrandom::getrandom(&mut b)
        .map_err(|e| format!("no randomness for the player's token ({e})"))?;
    Ok(b.iter().map(|x| format!("{x:02x}")).collect())
}

/// Reads one line of at most `MAX_LINE` bytes; `None` at the end of the connection.
fn read_line(r: &mut impl BufRead) -> Option<String> {
    let mut line = String::new();
    match r.by_ref().take(MAX_LINE).read_line(&mut line) {
        Ok(0) | Err(_) => None,
        Ok(_) => Some(line.trim_end().to_string()),
    }
}

fn write_msg(conn: &Mutex<Option<TcpStream>>, msg: &Value) -> Result<(), String> {
    let mut guard = conn.lock().map_err(|_| "the player connection is broken")?;
    let stream = guard.as_mut().ok_or("the player is not running")?;
    let mut line = serde_json::to_string(msg).map_err(|e| e.to_string())?;
    line.push('\n');
    if stream.write_all(line.as_bytes()).is_err() {
        *guard = None;
        return Err("the player has closed".into());
    }
    Ok(())
}

// ---------------------------------------------------------------- Helium's side

/// Owned by Helium's `AppState`: the listening port, the token and the live connection.
pub struct Host {
    listen: Mutex<Option<(u16, String)>>,
    conn: Mutex<Option<TcpStream>>,
}

impl Host {
    pub fn new() -> Self {
        Host {
            listen: Mutex::new(None),
            conn: Mutex::new(None),
        }
    }

    pub fn connected(&self) -> bool {
        self.conn.lock().map(|c| c.is_some()).unwrap_or(false)
    }

    pub fn send(&self, msg: &Value) -> Result<(), String> {
        write_msg(&self.conn, msg)
    }

    /// Starts the player if it is not running. Returns at once; the page hears `{ kind: "ready" }`
    /// once the player's window has loaded.
    pub fn start(&self, app: &AppHandle) -> Result<(), String> {
        if self.connected() {
            return Ok(());
        }
        let (port, token) = {
            let mut l = self.listen.lock().map_err(|_| "the player is broken")?;
            if l.is_none() {
                let listener = TcpListener::bind(("127.0.0.1", 0)).map_err(|e| {
                    format!("could not open a local connection for the player ({e})")
                })?;
                let port = listener.local_addr().map_err(|e| e.to_string())?.port();
                let token = random_token()?;
                let (app2, tok2) = (app.clone(), token.clone());
                std::thread::Builder::new()
                    .name("player-accept".into())
                    .spawn(move || accept_loop(listener, tok2, app2))
                    .map_err(|e| e.to_string())?;
                *l = Some((port, token));
            }
            l.clone().ok_or("the player is broken")?
        };
        let req = json!({ "port": port, "token": token });
        std::fs::write(request_path(), req.to_string())
            .map_err(|e| format!("could not start the player ({e})"))?;
        spawn_player()
    }
}

impl Default for Host {
    fn default() -> Self {
        Self::new()
    }
}

/// Accepts the player's connection (again, if a player is started a second time). Anything that
/// does not send the right token first is dropped.
fn accept_loop(listener: TcpListener, token: String, app: AppHandle) {
    for stream in listener.incoming().flatten() {
        let _ = stream.set_read_timeout(Some(HELLO_WAIT));
        let Ok(read_half) = stream.try_clone() else {
            continue;
        };
        let mut reader = BufReader::new(read_half);
        if read_line(&mut reader).as_deref() != Some(&format!("HELLO {token}")) {
            let _ = stream.shutdown(Shutdown::Both);
            continue;
        }
        let _ = stream.set_read_timeout(None);
        let _ = std::fs::remove_file(request_path());
        let host = &app.state::<crate::AppState>().player;
        if let Ok(mut c) = host.conn.lock() {
            if let Some(old) = c.take() {
                let _ = old.shutdown(Shutdown::Both);
            }
            *c = Some(stream);
        }
        let app2 = app.clone();
        let _ = std::thread::Builder::new()
            .name("player-read".into())
            .spawn(move || {
                while let Some(line) = read_line(&mut reader) {
                    if let Ok(v) = serde_json::from_str::<Value>(&line) {
                        let _ = app2.emit_to("main", "player-msg", v);
                    }
                }
                if let Ok(mut c) = app2.state::<crate::AppState>().player.conn.lock() {
                    *c = None;
                }
                let _ = app2.emit_to("main", "player-msg", json!({ "kind": "gone" }));
            });
    }
}

/// Starts the second copy of this program, not as a child of this one where the system allows.
fn spawn_player() -> Result<(), String> {
    let exe = std::env::current_exe()
        .map_err(|e| format!("could not find the app to start the player ({e})"))?;
    #[cfg(target_os = "windows")]
    {
        // The shell starts it, so the shell is its parent. Explorer passes no arguments on, so
        // the player recognises itself by the request file instead.
        let windir = std::env::var_os("WINDIR")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from(r"C:\Windows"));
        std::process::Command::new(windir.join("explorer.exe"))
            .arg(&exe)
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("could not start the player ({e})"))
    }
    #[cfg(target_os = "macos")]
    {
        // `open -n` asks the system to start a new copy, so it is not a child of this one
        let bundle = exe
            .ancestors()
            .nth(3)
            .filter(|p| p.extension().is_some_and(|x| x == "app"));
        let mut cmd = std::process::Command::new("/usr/bin/open");
        match bundle {
            Some(b) => cmd.arg("-n").arg("-a").arg(b).arg("--args").arg(ARG),
            None => cmd.arg("-n").arg(&exe).arg("--args").arg(ARG),
        };
        cmd.spawn()
            .map(|_| ())
            .map_err(|e| format!("could not start the player ({e})"))
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let mut child = std::process::Command::new(&exe)
            .arg(ARG)
            .spawn()
            .map_err(|e| format!("could not start the player ({e})"))?;
        // reap it when it ends, so no zombie process is left
        let _ = std::thread::Builder::new()
            .name("player-wait".into())
            .spawn(move || {
                let _ = child.wait();
            });
        Ok(())
    }
}

// ---------------------------------------------------------------- the player's side

pub struct Request {
    port: u16,
    token: String,
}

/// Called first in `main`: is this copy the player? Claims a fresh request file by renaming it,
/// so only one copy can take it.
pub fn claim() -> Option<Request> {
    let by_arg = std::env::args().any(|a| a == ARG);
    if !by_arg && !cfg!(target_os = "windows") {
        return None;
    }
    let path = request_path();
    let age = std::fs::metadata(&path)
        .ok()?
        .modified()
        .ok()?
        .elapsed()
        .ok()?;
    if age > REQUEST_FRESH {
        return None;
    }
    let mine =
        std::env::temp_dir().join(format!("helium-player-claimed-{}.json", std::process::id()));
    std::fs::rename(&path, &mine).ok()?;
    let text = std::fs::read_to_string(&mine).ok();
    let _ = std::fs::remove_file(&mine);
    let v: Value = serde_json::from_str(&text?).ok()?;
    let port = u16::try_from(v.get("port")?.as_u64()?).ok()?;
    let token = v.get("token")?.as_str()?.to_string();
    (token.len() == 64 && token.chars().all(|c| c.is_ascii_hexdigit()))
        .then_some(Request { port, token })
}

struct PlayerConn(Mutex<Option<TcpStream>>);

/// The player page passes on what YouTube's player said, and its own notes (ready, pong).
#[tauri::command]
fn player_reply(conn: tauri::State<'_, PlayerConn>, msg: Value) -> Result<(), String> {
    write_msg(&conn.0, &msg)
}

/// Runs this copy as the player: one small window, no tray, no data file, no hotkeys.
pub fn run(req: Request, context: tauri::Context<tauri::Wry>, browser_args: &'static str) {
    let result = tauri::Builder::default()
        .manage(PlayerConn(Mutex::new(None)))
        .invoke_handler(tauri::generate_handler![player_reply])
        .setup(move |app| {
            let mut stream = TcpStream::connect(("127.0.0.1", req.port))?;
            stream.write_all(format!("HELLO {}\n", req.token).as_bytes())?;
            let read_half = stream.try_clone()?;
            if let Ok(mut c) = app.state::<PlayerConn>().0.lock() {
                *c = Some(stream);
            }
            let builder = tauri::WebviewWindowBuilder::new(
                app,
                PLAYER_LABEL,
                tauri::WebviewUrl::App("player.html".into()),
            )
            .title("Helium Player")
            .inner_size(PLAYER_SIZE.0, PLAYER_SIZE.1)
            .min_inner_size(240.0, 160.0)
            .visible(false)
            // its own web view data, so it gets its own browser process (see the top of this file)
            .data_directory(std::env::temp_dir().join("HeliumPlayerWebView"));
            #[cfg(target_os = "windows")]
            let builder = builder.additional_browser_args(browser_args);
            #[cfg(not(target_os = "windows"))]
            let _ = browser_args;
            builder.build()?;
            let handle = app.handle().clone();
            std::thread::Builder::new()
                .name("player-read".into())
                .spawn(move || {
                    let mut reader = BufReader::new(read_half);
                    while let Some(line) = read_line(&mut reader) {
                        let Ok(v) = serde_json::from_str::<Value>(&line) else {
                            continue;
                        };
                        let win = handle.get_webview_window(PLAYER_LABEL);
                        match v.get("kind").and_then(Value::as_str) {
                            Some("quit") => break,
                            Some("show") => {
                                if let Some(w) = win {
                                    let _ = w.unminimize();
                                    let _ = w.show();
                                }
                            }
                            // 2.9 Stream privacy: hidden while Private is on, shown again only if
                            // it was Private that hid it (the music keeps playing)
                            Some("hide") => {
                                if let Some(w) = &win {
                                    if w.is_visible().unwrap_or(false) {
                                        let _ = w.hide();
                                        HIDDEN_FOR_PRIVACY
                                            .store(true, std::sync::atomic::Ordering::Relaxed);
                                    }
                                }
                            }
                            Some("unhide") => {
                                if HIDDEN_FOR_PRIVACY
                                    .swap(false, std::sync::atomic::Ordering::Relaxed)
                                {
                                    if let Some(w) = &win {
                                        let _ = w.show();
                                    }
                                }
                            }
                            Some("stop") => {
                                if let Some(w) = &win {
                                    let _ = w.hide();
                                }
                                let _ = handle.emit_to(PLAYER_LABEL, "player-cmd", v);
                            }
                            _ => {
                                let _ = handle.emit_to(PLAYER_LABEL, "player-cmd", v);
                            }
                        }
                    }
                    handle.exit(0); // Helium quit or said so: the player goes too
                })?;
            Ok(())
        })
        .on_window_event(|window, event| {
            // closing the player window stops the music; the process stays for the next song
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
                let conn = window.app_handle().state::<PlayerConn>();
                let _ = write_msg(&conn.0, &json!({ "kind": "closed" }));
                let _ = window.emit_to(PLAYER_LABEL, "player-cmd", json!({ "kind": "stop" }));
            }
        })
        .build(context);
    match result {
        Ok(app) => app.run(|_, event| {
            if let tauri::RunEvent::ExitRequested {
                api, code: None, ..
            } = event
            {
                api.prevent_exit(); // hidden window: stay until Helium says quit
            }
        }),
        Err(e) => eprintln!("the player could not start: {e}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tokens_are_long_random_hex() {
        let (a, b) = (
            random_token().expect("token"),
            random_token().expect("token"),
        );
        assert_eq!(a.len(), 64);
        assert!(a.chars().all(|c| c.is_ascii_hexdigit()));
        assert_ne!(a, b);
    }

    #[test]
    fn lines_longer_than_the_limit_are_cut() {
        let long = "x".repeat(MAX_LINE as usize + 10) + "\nnext\n";
        let mut r = BufReader::new(long.as_bytes());
        assert_eq!(read_line(&mut r).map(|l| l.len()), Some(MAX_LINE as usize));
        let mut r = BufReader::new(&b"one\ntwo\n"[..]);
        assert_eq!(read_line(&mut r).as_deref(), Some("one"));
        assert_eq!(read_line(&mut r).as_deref(), Some("two"));
        assert_eq!(read_line(&mut r), None);
    }
}
