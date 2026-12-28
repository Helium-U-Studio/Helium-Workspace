//! Calendar by Helium U Studios: the Rust side of the app.
//! The screens are the web pages in ../web; this file does everything behind them:
//! saving, windows and splash, tray, notifications, dialogs, clipboard, start-up, your songs,
//! and keeps the app offline.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod aloud;
mod audio;
mod backup;
mod bookmore;
mod books;
mod boxes;
mod bytecode;
mod code;
mod devlinks;
mod docmedia;
mod ghactions;
mod gitstatus;
mod hangprobe;
mod hello;
mod importfolder;
mod launcher;
mod library;
mod live2d;
mod lock;
mod lockfiles;
mod lsp;
mod mail;
mod mcp;
mod narrator;
mod office;
mod online;
mod pdfpass;
mod phone;
mod player;
mod privacy;
mod projects;
mod rbox;
mod reader;
mod reroute;
mod rproc;
mod savefile;
mod search;
mod seqid;
mod share;
mod storage;
mod stt;
mod synth;
mod system;
mod toast_id;
mod todoscan;
mod updates;
mod vault;
mod vaultdir;
mod vaultold;
#[cfg(feature = "watch")]
mod watch;
#[cfg(feature = "watch-spike")]
mod watch_spike;
mod ytlist;

use audio::{Cmd, Music};
use base64::Engine as _;
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        Arc, Mutex,
    },
    time::{Duration, Instant, SystemTime},
};
use tauri::{
    ipc::Response,
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder, WindowEvent, Wry,
};
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;
use zeroize::Zeroizing;

const SPLASH_MIN: Duration = Duration::from_millis(1100);
// "weba" is WebM sound, which is what voice notes recorded in the app are saved as
const AUDIO_EXT: &[&str] = &["mp3", "m4a", "aac", "ogg", "oga", "wav", "flac", "weba"];
const IMAGE_EXT: &[&str] = &["png", "jpg", "jpeg", "gif", "webp", "bmp", "avif"];
const VIDEO_EXT: &[&str] = &["mp4", "m4v", "webm", "mov", "ogv"];
/// a 3D character (2.7 test 2): kept in the media folder like a picture, shown by vendor/vrm
const MODEL_EXT: &[&str] = &["vrm"];
const DARK_BG: (u8, u8, u8) = (17, 19, 24);
const LIGHT_BG: (u8, u8, u8) = (246, 247, 249);

struct AppState {
    data_dir: PathBuf,
    /// the YouTube player's process, when it is running (player.rs)
    player: player::Host,
    started: Instant,
    hidden_start: bool,
    ready: AtomicBool,
    close_to_tray: AtomicBool,
    tray_notice_shown: AtomicBool,
    save_lock: Mutex<()>,
    /// set when the data file came from a newer app version: nothing is saved
    read_only: AtomicBool,
    /// a message about the last load (recovered from backup, newer version…)
    load_note: Mutex<Option<String>>,
    login_item: Mutex<Option<CheckMenuItem<Wry>>>,
    music: Music,
    /// the full-text index; dropping it stops its thread
    search: search::Search,
    /// when the backup schedule was last looked at, so saves don't scan the folder each time
    backup_checked: Mutex<Option<Instant>>,
    /// the vault's key while it is unlocked, and its auto-lock watcher (vault.rs)
    vault: Arc<vault::Vault>,
    /// keep awake, and what airplane mode turned off (system.rs)
    system: system::Kept,
    /// offline speech-to-text: one job at a time (stt.rs)
    stt: stt::Stt,
    /// 2.9 Stream privacy: the switch, held notifications, windows it hid (privacy.rs)
    privacy: privacy::Privacy,
    /// the Private hotkey as registered now, if it could be
    privacy_key: Mutex<Option<tauri_plugin_global_shortcut::Shortcut>>,
    /// 2.9 item 25: language servers for Library › Code (lsp.rs)
    lsp: Arc<lsp::Servers>,
    /// 3.0 Assistants: the local door helium-mcp connects to, closed unless turned on (mcp.rs)
    mcp: Arc<mcp::Door>,
    /// 3.2 Updates: the version found, and the one downloaded and waiting (updates.rs)
    updates: updates::Updates,
}

/// How often a save looks at whether a scheduled backup is due.
const BACKUP_CHECK_EVERY: Duration = Duration::from_secs(10 * 60);

fn e2s(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn music_dir(s: &AppState) -> PathBuf {
    s.data_dir.join("music")
}
fn read_data(dir: &Path) -> Value {
    storage::load(dir).data
}
fn prefs(dir: &Path) -> Value {
    read_data(dir)
        .pointer("/settings/prefs")
        .cloned()
        .unwrap_or(Value::Null)
}
fn is_false(v: &Value, key: &str) -> bool {
    v.get(key) == Some(&Value::Bool(false))
}

// ---------------------------------------------------------------- storage

#[tauri::command]
async fn load_data(state: State<'_, AppState>) -> Result<Value, String> {
    let loaded = storage::load(&state.data_dir);
    if loaded.locked {
        // the workspace lock: the page shows the lock screen, with only the reminders to fire
        state.read_only.store(true, Ordering::Relaxed);
        return Ok(json!({ "locked": true, "reminders": lock::plain_reminders(&state.data_dir) }));
    }
    state.read_only.store(loaded.read_only, Ordering::Relaxed);
    if let Ok(mut n) = state.load_note.lock() {
        *n = loaded.note;
    }
    Ok(loaded.data)
}

/// Anything unusual about the last load: { note, readOnly }
#[tauri::command(async)]
fn data_status(state: State<'_, AppState>) -> Value {
    let note = state.load_note.lock().ok().and_then(|n| n.clone());
    json!({ "note": note, "readOnly": state.read_only.load(Ordering::Relaxed) })
}

#[tauri::command]
async fn save_data(state: State<'_, AppState>, data: Value) -> Result<(), String> {
    let _guard = state.save_lock.lock().map_err(e2s)?;
    storage::save(&state.data_dir, data.clone()).map_err(e2s)?;
    scheduled_backup(&state, &data);
    state.search.submit(data);
    Ok(())
}

/// Takes the scheduled backup when it is due. Failing to back up must never fail a save, so
/// problems are logged and the next check tries again.
fn scheduled_backup(state: &AppState, saved: &Value) {
    let Ok(mut checked) = state.backup_checked.lock() else {
        return;
    };
    if checked.is_some_and(|t| t.elapsed() < BACKUP_CHECK_EVERY) {
        return;
    }
    *checked = Some(Instant::now());
    let (every, keep) = backup::schedule_of(saved);
    if let Err(e) = backup::run_schedule(&state.data_dir, every, keep, SystemTime::now()) {
        eprintln!("backup: {e}");
    }
}

// ---------------------------------------------------------------- search

/// `{ status: "ready" | "indexing" | "unavailable", results: [{ kind, id, title, snippet }] }`
#[tauri::command]
async fn search_query(
    state: State<'_, AppState>,
    query: String,
    limit: Option<u32>,
) -> Result<Value, String> {
    Ok(state.search.query(&query, limit.unwrap_or(SEARCH_LIMIT)))
}
/// Results a search returns when the page does not say how many it wants.
const SEARCH_LIMIT: u32 = 30;

// ---------------------------------------------------------------- online library (needs internet)

/// Searches one literature source. `{ source, items }`, or an error the page can show;
/// the error text "offline" means there is no connection.
#[tauri::command]
async fn online_search(source: String, query: String, newest: bool) -> Result<Value, String> {
    off_the_pool(move || online::search(&source, &query, newest)).await
}

/// Free books from public archives (books.rs): one page from one source.
#[tauri::command]
async fn online_books(ask: books::Ask) -> Result<Value, String> {
    off_the_pool(move || books::find(&ask)).await
}

/// Runs network work on a blocking thread. These calls wait on other computers (and pause on
/// purpose between requests), so run directly they would hold up the few threads that serve
/// every other command, saving included.
async fn off_the_pool<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|e| format!("the request stopped unexpectedly: {e}"))?
}

/// Installed programs for the Desktop view: `[{ name, path, icon }]`.
#[tauri::command]
async fn launcher_scan(state: State<'_, AppState>) -> Result<Value, String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || launcher::scan(&dir)).await
}

/// The user picks a program file in the system dialog; it can then be started from the desktop.
#[tauri::command]
async fn launcher_pick(app: AppHandle, state: State<'_, AppState>) -> Result<Value, String> {
    #[cfg(target_os = "macos")]
    let exts: &[&str] = &["app"];
    #[cfg(not(target_os = "macos"))]
    let exts: &[&str] = &["exe", "lnk"];
    let Some(path) = pick_files(&app, "Add a program to the desktop", "Programs", exts)
        .into_iter()
        .next()
    else {
        return Ok(Value::Null);
    };
    launcher::add_picked(&state.data_dir, &path)
}

/// The icons of programs already on the Desktop, read again: `{ path: icon }`.
#[tauri::command]
async fn launcher_icons(state: State<'_, AppState>, paths: Vec<String>) -> Result<Value, String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || Ok(launcher::icons(&dir, &paths))).await
}

/// Opens Task Manager (Activity Monitor on a Mac).
#[tauri::command]
async fn open_task_manager() -> Result<(), String> {
    off_the_pool(launcher::open_task_manager).await
}

/// Starts a program that is on the desktop (only ones the launcher found or the user picked).
#[tauri::command]
async fn launcher_open(state: State<'_, AppState>, path: String) -> Result<(), String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || launcher::open(&dir, &path)).await
}

// ---------- project folders and developer links (2.8b) ----------
// The page names a project by id and a path inside it; projects.rs checks the path, devlinks.rs
// starts the program. See decision 026.

/// Project folders: `[{ id, name, root, added, present }]`.
#[tauri::command]
async fn projects_list(state: State<'_, AppState>) -> Result<Value, String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        projects::list(&dir).and_then(|l| serde_json::to_value(l).map_err(|e| e.to_string()))
    })
    .await
}

/// The user picks a folder in the system dialog; it becomes a project. `null` if cancelled.
#[tauri::command]
async fn projects_add(app: AppHandle, state: State<'_, AppState>) -> Result<Value, String> {
    let Some(folder) = pick_folder(&app, "Add a project folder") else {
        return Ok(Value::Null);
    };
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        projects::add(&dir, &folder)
            .and_then(|p| serde_json::to_value(p).map_err(|e| e.to_string()))
    })
    .await
}

#[tauri::command]
async fn projects_remove(state: State<'_, AppState>, id: String) -> Result<(), String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || projects::remove(&dir, &id)).await
}

#[tauri::command]
async fn projects_rename(
    state: State<'_, AppState>,
    id: String,
    name: String,
) -> Result<Value, String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        projects::rename(&dir, &id, &name)
            .and_then(|p| serde_json::to_value(p).map_err(|e| e.to_string()))
    })
    .await
}

/// Which of the two programs this computer has: `{ vscode, githubDesktop }`.
#[tauri::command]
async fn devlinks_installed() -> Result<Value, String> {
    off_the_pool(|| {
        Ok(json!({
            "vscode": devlinks::find(devlinks::Tool::VsCode).is_some(),
            "githubDesktop": devlinks::find(devlinks::Tool::GitHubDesktop).is_some(),
        }))
    })
    .await
}

/// Opens a project in VS Code: the folder, or a file in it (at a line). `{ ok: true }`, or
/// `{ missing, message, download }` when VS Code is not installed.
#[tauri::command]
async fn project_open_vscode(
    state: State<'_, AppState>,
    id: String,
    path: Option<String>,
    line: Option<u32>,
) -> Result<Value, String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        let (p, target) = projects::resolve(&dir, &id, path.as_deref().unwrap_or(""))?;
        let Some(code) = devlinks::find(devlinks::Tool::VsCode) else {
            return Ok(devlinks::not_installed(devlinks::Tool::VsCode));
        };
        let root = projects::resolve_in(Path::new(&p.root), "").map_err(|r| r.message(&p.name))?;
        let args = if target.is_dir() {
            if line.is_some() {
                return Err("A line number needs a file, not a folder.".into());
            }
            devlinks::vscode_args(&target, None, None)?
        } else {
            devlinks::vscode_args(&root, Some(&target), line)?
        };
        devlinks::launch(devlinks::Tool::VsCode, &code, &args)?;
        Ok(json!({ "ok": true }))
    })
    .await
}

/// Opens a project's folder in GitHub Desktop (as its own `github` command does).
#[tauri::command]
async fn project_open_github_desktop(
    state: State<'_, AppState>,
    id: String,
) -> Result<Value, String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        let (_, root) = projects::resolve(&dir, &id, "")?;
        let Some(ghd) = devlinks::find(devlinks::Tool::GitHubDesktop) else {
            return Ok(devlinks::not_installed(devlinks::Tool::GitHubDesktop));
        };
        devlinks::launch(
            devlinks::Tool::GitHubDesktop,
            &ghd,
            &devlinks::github_desktop_open_args(&root)?,
        )?;
        Ok(json!({ "ok": true }))
    })
    .await
}

/// GitHub Desktop's clone dialog for an address (`owner/repo` or an https address).
#[tauri::command]
async fn github_desktop_clone(url: String) -> Result<Value, String> {
    off_the_pool(move || {
        let args = devlinks::github_desktop_clone_args(&url)?;
        let Some(ghd) = devlinks::find(devlinks::Tool::GitHubDesktop) else {
            return Ok(devlinks::not_installed(devlinks::Tool::GitHubDesktop));
        };
        devlinks::launch(devlinks::Tool::GitHubDesktop, &ghd, &args)?;
        Ok(json!({ "ok": true }))
    })
    .await
}

/// Read-only git status of a project (gitstatus.rs). Never fetches.
#[tauri::command]
async fn project_git_status(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        let (_, root) = projects::resolve(&dir, &id, "")?;
        gitstatus::read(&root)
    })
    .await
}

/// The latest run of one GitHub Actions workflow (ghactions.rs). Needs internet; opt-in.
#[tauri::command]
async fn gh_actions_status(
    repo: String,
    workflow: String,
    branch: Option<String>,
) -> Result<Value, String> {
    off_the_pool(move || ghactions::status(&repo, &workflow, branch.as_deref().unwrap_or(""))).await
}

/// Saves a GitHub token in the system's credential store. The page never gets it back.
#[tauri::command]
async fn gh_actions_token_save(token: String) -> Result<(), String> {
    off_the_pool(move || ghactions::save_token(&token)).await
}

#[tauri::command]
async fn gh_actions_token_forget() -> Result<(), String> {
    off_the_pool(|| {
        ghactions::forget_token();
        Ok(())
    })
    .await
}

/// Whether a token is saved (true / false), never the token.
#[tauri::command]
async fn gh_actions_token_saved() -> Result<bool, String> {
    off_the_pool(|| Ok(ghactions::load_token().is_some())).await
}

/// TODO and FIXME lines in a project (todoscan.rs): capped, offline, links not followed.
#[tauri::command]
async fn project_todos(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        let (_, root) = projects::resolve(&dir, &id, "")?;
        todoscan::scan(&root).and_then(|s| serde_json::to_value(s).map_err(|e| e.to_string()))
    })
    .await
}

/// Headlines from one news feed the user has added: `{ name, items: [{ title, link, date }] }`.
#[tauri::command]
async fn news_feed(url: String) -> Result<Value, String> {
    off_the_pool(move || online::news(&url)).await
}

/// Asks Unpaywall whether a free copy of a DOI exists: `{ access, fileUrl, pageUrl }`.
#[tauri::command]
async fn online_free_copy(doi: String, email: String) -> Result<Value, String> {
    off_the_pool(move || online::free_copy(&doi, &email)).await
}

/// Gmail alerts: checks the address and app password with Gmail, then keeps them in the
/// system's credential store. Returns what `mail_check` returns.
#[tauri::command]
async fn mail_setup(email: String, password: String) -> Result<Value, String> {
    let email = email.trim().to_string();
    let password: String = password.chars().filter(|c| !c.is_whitespace()).collect(); // Google shows it in groups of four
    if email.len() > 200 || !email.contains('@') || password.is_empty() || password.len() > 200 {
        return Err("Type your Gmail address and the 16-letter app password.".into());
    }
    off_the_pool(move || {
        let summary = mail::check(&email, &password)?;
        mail::save_secret(&email, &password)?;
        Ok(json!({ "email": email, "summary": summary }))
    })
    .await
}

/// Unread mail in the inbox: `{ email, summary: { unread, items } }`. Errs with "not set up".
#[tauri::command]
async fn mail_check() -> Result<Value, String> {
    off_the_pool(|| {
        let (email, password) = mail::load_secret().ok_or("not set up")?;
        let summary = mail::check(&email, &password)?;
        Ok(json!({ "email": email, "summary": summary }))
    })
    .await
}

/// Removes the saved Gmail app password.
#[tauri::command]
fn mail_forget() {
    mail::forget_secret();
}

/// The text of a Library PDF, read by the page's PDF reader, kept for search.
#[tauri::command(async)]
fn library_set_text(state: State<'_, AppState>, file: String, text: String) -> Result<(), String> {
    library::set_text(&state.data_dir, &file, &text)
}
/// A window opened while "Hide Helium from screen shares" is on gets it too.
fn privacy_protect_new(app: &AppHandle, state: &AppState) {
    if state.privacy.get().hide_from_capture {
        for (_, w) in app.webview_windows() {
            let _ = w.set_content_protected(true);
        }
    }
}

// ---------------------------------------------------------------- Watch (watch.rs, 2.8)
// All async: creating a webview from a synchronous command deadlocks on Windows (wry#583).

/// Opens a Watch tab at `bounds` (or shows it there) and returns its label.
#[cfg(feature = "watch")]
#[tauri::command(async)]
fn watch_open(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    url: String,
    bounds: watch::Bounds,
) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    let args = WV2_ARGS;
    #[cfg(not(target_os = "windows"))]
    let args = "";
    watch::open(&app, &id, &url, bounds, &state.data_dir, args)
}
#[cfg(feature = "watch")]
#[tauri::command(async)]
fn watch_bounds(app: AppHandle, label: String, bounds: watch::Bounds) -> Result<(), String> {
    watch::set_bounds(&app, &label, bounds)
}
#[cfg(feature = "watch")]
#[tauri::command(async)]
fn watch_shown(app: AppHandle, label: String, shown: bool) -> Result<(), String> {
    watch::set_shown(&app, &label, shown)
}
/// 3.3.1: the address bar: go somewhere in this tab.
#[cfg(feature = "watch")]
#[tauri::command(async)]
fn watch_go(app: AppHandle, label: String, url: String) -> Result<(), String> {
    watch::go(&app, &label, &url)
}
/// 3.5.0: the person said yes to a program a page wanted to save. True when the tab was sent for it
/// again; false when only the page itself can start it (press its button once more).
#[cfg(feature = "watch")]
#[tauri::command(async)]
fn watch_download_allow(app: AppHandle, label: String, url: String, name: String) -> bool {
    watch::allow_download(&url, &name);
    watch::go(&app, &label, &url).is_ok()
}
/// 3.5.0: what a Python or Rust file compiles to (Library › Code). It is never run.
#[tauri::command(async)]
fn code_bytecode(lang: String, form: String, level: u8, text: String) -> Result<String, String> {
    bytecode::compile(&lang, &form, level, &text)
}
/// 3.5.0: shows a file that was saved into the Downloads folder.
#[tauri::command(async)]
fn download_show(app: AppHandle, name: String) -> Result<(), String> {
    reader::show_download(&app, &name)
}
/// 3.3.1: back, forward, reload or stop.
#[cfg(feature = "watch")]
#[tauri::command(async)]
fn watch_step(app: AppHandle, label: String, what: String) -> Result<(), String> {
    watch::step(&app, &label, &what)
}
#[cfg(feature = "watch")]
#[tauri::command(async)]
fn watch_pause(app: AppHandle, label: String) -> Result<(), String> {
    watch::pause_media(&app, &label)
}
#[cfg(feature = "watch")]
#[tauri::command(async)]
fn watch_hide_all(app: AppHandle) {
    watch::hide_all(&app)
}
#[cfg(feature = "watch")]
#[tauri::command(async)]
fn watch_close(app: AppHandle, label: String) -> Result<(), String> {
    watch::close(&app, &label)
}
/// 2.9: puts a tab to sleep and returns the address to wake it at (watch.rs `unload`).
#[cfg(feature = "watch")]
#[tauri::command(async)]
fn watch_unload(
    app: AppHandle,
    state: State<'_, AppState>,
    label: String,
) -> Result<Option<String>, String> {
    #[cfg(target_os = "windows")]
    let args = WV2_ARGS;
    #[cfg(not(target_os = "windows"))]
    let args = "";
    watch::unload(&app, &label, &state.data_dir, args)
}
/// 2.9: Windows pauses a hidden tab (no CPU, page kept); elsewhere an error the page expects.
#[cfg(feature = "watch")]
#[tauri::command(async)]
fn watch_suspend(app: AppHandle, label: String) -> Result<(), String> {
    watch::suspend(&app, &label)
}
/// 2.9: mutes or unmutes a tab (Stream privacy).
#[cfg(feature = "watch")]
#[tauri::command(async)]
fn watch_mute(app: AppHandle, label: String, on: bool) -> Result<(), String> {
    watch::set_muted(&app, &label, on)
}
/// 2.9: whether the keeper webview is there (Settings › Privacy and the tests).
#[cfg(feature = "watch")]
#[tauri::command(async)]
fn watch_keeper(app: AppHandle) -> bool {
    watch::keeper_alive(&app)
}
#[cfg(feature = "watch")]
#[tauri::command(async)]
fn watch_tabs(app: AppHandle) -> Vec<String> {
    watch::open_tabs(&app)
}
#[cfg(feature = "watch")]
#[tauri::command(async)]
fn watch_clear_data(app: AppHandle, state: State<'_, AppState>) -> Result<u64, String> {
    watch::clear_data(&app, &state.data_dir)
}
#[cfg(feature = "watch")]
#[tauri::command(async)]
fn watch_profile_size(state: State<'_, AppState>) -> u64 {
    watch::profile_size(&state.data_dir)
}
/// Scripted tests only: the local stand-in Watch may load (watch.rs).
#[cfg(all(feature = "watch", feature = "e2e"))]
#[tauri::command(async)]
fn watch_test_base() -> Option<String> {
    watch::test_base()
}

/// "Open this tab in Opera GX": the address comes from the tab itself, never from the page.
#[cfg(feature = "watch")]
#[tauri::command(async)]
fn watch_open_in_opera_gx(
    app: AppHandle,
    state: State<'_, AppState>,
    label: String,
) -> Result<(), String> {
    let url = watch::current_url(&app, &label).ok_or("That tab is not on an https page.")?;
    launcher::open_url_in_opera_gx(&state.data_dir, &url)
}

// ---------------------------------------------------------------- workspace lock (lock.rs)

/// `{ enabled, unlocked }`
#[tauri::command]
fn lock_status() -> Value {
    lock::status()
}
/// Turns the lock on: seals the data the page sends and every other file. Returns the recovery
/// key to show once. Helium restarts afterwards (lock_restart) so the search index moves to memory.
#[tauri::command]
async fn lock_setup(
    app: AppHandle,
    state: State<'_, AppState>,
    password: String,
    data: Value,
) -> Result<String, String> {
    let password = Zeroizing::new(password);
    let dir = state.data_dir.clone();
    let _guard = state.save_lock.lock().map_err(e2s)?;
    let rec = lock::setup(&dir, &password)?;
    storage::save(&dir, data).map_err(e2s)?;
    lock::seal_existing(&dir)?;
    seal_files_now(&app, &dir);
    Ok(rec.to_string())
}
/// 2.9: Library files, pictures and music are sealed in the background (lockfiles.rs); the page
/// is told the progress (`lock-files`). Started after setup and after every unlock.
fn seal_files_now(app: &AppHandle, dir: &Path) {
    let app = app.clone();
    lockfiles::seal_all_in_background(dir.to_path_buf(), move |done, total| {
        let _ = app.emit_to(
            "main",
            "lock-files",
            serde_json::json!({ "done": done, "total": total }),
        );
    });
}
/// Unlocks with the password: true when it was right
#[tauri::command]
async fn lock_unlock(
    app: AppHandle,
    state: State<'_, AppState>,
    password: String,
) -> Result<bool, String> {
    let password = Zeroizing::new(password);
    let dir = state.data_dir.clone();
    let d2 = dir.clone();
    let ok = off_the_pool(move || lock::unlock(&dir, &password)).await?;
    if ok {
        seal_files_now(&app, &d2); // anything left plain from last time
    }
    Ok(ok)
}
// ---- Windows Hello for the workspace lock (hello.rs, 2.9 item 21) ----
// Every call waits while Windows shows its own prompt, so each runs off the async pool.

/// Whether Hello can be used here, and whether it is set up for this workspace.
#[tauri::command]
async fn lock_hello_status(state: State<'_, AppState>) -> Result<Value, String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        let on = lock::enabled() && lock::hello_challenge(&dir).ok().flatten().is_some();
        Ok(serde_json::json!({ "available": hello::available(), "on": on }))
    })
    .await
}
fn hello_answer(
    o: hello::Outcome,
    then: impl FnOnce(&[u8]) -> Result<bool, String>,
) -> Result<Value, String> {
    use serde_json::json;
    Ok(match o {
        hello::Outcome::Secret(s) => match then(&s[..])? {
            true => json!({ "ok": true }),
            false => {
                json!({ "ok": false, "message": "That did not open the workspace. Use your password." })
            }
        },
        hello::Outcome::Cancelled => json!({ "ok": false, "cancelled": true }),
        hello::Outcome::NotSetUp => {
            json!({ "ok": false, "message": "Windows Hello is not set up for Helium on this account any more. Use your password, then turn Windows Hello on again in Settings." })
        }
        hello::Outcome::Unavailable(m) => json!({ "ok": false, "message": m }),
    })
}
/// Turns Hello on: the password first (wrong: `{ ok: false, wrong: true }`), then Windows' prompt.
#[tauri::command]
async fn lock_hello_on(state: State<'_, AppState>, password: String) -> Result<Value, String> {
    let password = Zeroizing::new(password);
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        if !lock::check(&dir, &password)? {
            return Ok(serde_json::json!({ "ok": false, "wrong": true }));
        }
        let challenge = lock::hello_new_challenge()?;
        let outcome = hello::create_and_sign(&challenge);
        hello_answer(outcome, |secret| {
            lock::hello_attach(&dir, &password, &challenge, secret)
        })
    })
    .await
}
/// Unlocks with Windows Hello.
#[tauri::command]
async fn lock_hello_unlock(app: AppHandle, state: State<'_, AppState>) -> Result<Value, String> {
    let dir = state.data_dir.clone();
    let d2 = dir.clone();
    let answer = off_the_pool(move || {
        let Some(challenge) = lock::hello_challenge(&dir)? else {
            return Ok(serde_json::json!({ "ok": false, "message": "Windows Hello is not on for this workspace." }));
        };
        let outcome = hello::sign(&challenge);
        hello_answer(outcome, |secret| lock::hello_unlock(&dir, secret))
    })
    .await?;
    if answer.get("ok").and_then(Value::as_bool) == Some(true) {
        seal_files_now(&app, &d2);
    }
    Ok(answer)
}
/// Turns Hello off and deletes Helium's Hello key from Windows.
#[tauri::command]
async fn lock_hello_off(state: State<'_, AppState>) -> Result<(), String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        lock::hello_detach(&dir)?;
        hello::forget();
        Ok(())
    })
    .await
}

/// Unlocks with the recovery key and sets a new password: the new recovery key, or null when the
/// recovery key was wrong
#[tauri::command]
async fn lock_recover(
    state: State<'_, AppState>,
    recovery: String,
    password: String,
) -> Result<Option<String>, String> {
    let (recovery, password) = (Zeroizing::new(recovery), Zeroizing::new(password));
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        lock::recover(&dir, &recovery, &password).map(|r| r.map(|s| s.to_string()))
    })
    .await
}
/// A new password: the new recovery key, or null when the old password was wrong
#[tauri::command]
async fn lock_change(
    state: State<'_, AppState>,
    old: String,
    password: String,
) -> Result<Option<String>, String> {
    let (old, password) = (Zeroizing::new(old), Zeroizing::new(password));
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        lock::change_password(&dir, &old, &password).map(|r| r.map(|s| s.to_string()))
    })
    .await
}
/// Checks the password, changing nothing (to open a locked note)
#[tauri::command]
async fn lock_check(state: State<'_, AppState>, password: String) -> Result<bool, String> {
    let password = Zeroizing::new(password);
    let dir = state.data_dir.clone();
    off_the_pool(move || lock::check(&dir, &password)).await
}
/// Locks now: the key is forgotten and the page reloads into the lock screen
#[tauri::command]
fn lock_now(app: AppHandle, state: State<'_, AppState>) {
    lock::lock_now();
    boxes::close(None); // and what has a lock of its own
    rproc::stop(None); // what it holds came from the workspace
    state.lsp.stop_all(); // they hold open files' text
    if let Some(w) = main_webview(&app) {
        let _ = w.eval("location.reload()");
    }
}
/// Turns the lock off: every file opens back to plain, the data is saved plain. False when the
/// password was wrong.
#[tauri::command]
async fn lock_disable(
    state: State<'_, AppState>,
    password: String,
    data: Value,
) -> Result<bool, String> {
    let password = Zeroizing::new(password);
    let dir = state.data_dir.clone();
    let _guard = state.save_lock.lock().map_err(e2s)?;
    if !lock::check(&dir, &password)? {
        return Ok(false);
    }
    // 2.9: Library files, pictures and music open first, while the key is still there
    lockfiles::open_all(&dir)?;
    if !lock::disable(&dir, &password)? {
        return Ok(false);
    }
    storage::save(&dir, data).map_err(e2s)?;
    Ok(true)
}
/// Restarts Helium (after turning the lock on or off, so the search index is set up again)
#[tauri::command]
fn lock_restart(app: AppHandle) {
    app.restart();
}
/// The coming reminders, kept readable for the lock screen
#[tauri::command]
fn lock_reminders(state: State<'_, AppState>, list: Value) -> Result<usize, String> {
    lock::set_plain_reminders(&state.data_dir, &list)
}
/// A locked note's text, sealed with the workspace key (base64)
#[tauri::command]
fn lock_seal_text(text: String) -> Result<String, String> {
    let text = Zeroizing::new(text);
    use base64::Engine;
    Ok(base64::engine::general_purpose::STANDARD.encode(lock::seal_bytes(text.as_bytes())?))
}
/// Opens a locked note's text (the page asks for the password first)
#[tauri::command]
fn lock_open_text(sealed: String) -> Result<String, String> {
    use base64::Engine;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(sealed.as_bytes())
        .map_err(|_| "The locked note is damaged.".to_string())?;
    let plain = lock::open_bytes(&bytes)?;
    Ok(String::from_utf8_lossy(&plain).into_owned())
}

// ---------------------------------------------------------------- an iPhone's screen (phone.rs, 3.8)

/// Which system this is, whether the program that speaks AirPlay is here, and whether it runs for us.
#[tauri::command(async)]
fn phone_status(state: State<'_, AppState>) -> Value {
    let program = phone::find(phone::chosen(&state.data_dir).as_deref());
    json!({ "os": std::env::consts::OS, "program": program.is_some(), "running": phone::running() })
}
/// You show where the program is. False when you closed the window.
#[tauri::command(async)]
fn phone_choose(app: AppHandle, state: State<'_, AppState>) -> Result<bool, String> {
    let Some(p) = pick_files(&app, "Where is uxplay-windows.exe?", "Program", &["exe"])
        .into_iter()
        .next()
    else {
        return Ok(false);
    };
    phone::choose(&state.data_dir, &p).map(|()| true)
}
/// Starts the program and sends the pictures through `to`, as raw bytes (phone.rs says how).
#[tauri::command(async)]
fn phone_start(
    state: State<'_, AppState>,
    to: tauri::ipc::Channel<tauri::ipc::InvokeResponseBody>,
) -> Result<(), String> {
    let program = phone::find(phone::chosen(&state.data_dir).as_deref())
        .ok_or("The program that receives the phone’s screen is not on this computer yet.")?;
    phone::start(&program, move |m| {
        to.send(tauri::ipc::InvokeResponseBody::Raw(m)).is_ok()
    })
}
#[tauri::command(async)]
fn phone_stop() {
    phone::stop();
}

// ---------------------------------------------------------------- locks for one thing at a time (boxes.rs, 3.8)

/// Makes a lock, open: `{ head, recovery }`. Deriving a key takes a moment, so never on the window's thread.
#[tauri::command(async)]
fn box_make(id: String, password: String) -> Result<Value, String> {
    boxes::make(&id, &Zeroizing::new(password))
}
/// The contents, or null when neither the password nor the recovery key fits.
#[tauri::command(async)]
fn box_open(id: String, head: Value, enc: Value, secret: String) -> Result<Option<String>, String> {
    Ok(boxes::open(&id, &head, &enc, &Zeroizing::new(secret))?.map(|t| t.to_string()))
}
#[tauri::command(async)]
fn box_seal(id: String, text: String) -> Result<Value, String> {
    boxes::seal(&id, &Zeroizing::new(text))
}
#[tauri::command(async)]
fn box_rekey(id: String, password: String) -> Result<Value, String> {
    boxes::rekey(&id, &Zeroizing::new(password))
}
/// Forgets the key of one lock, or of all of them
#[tauri::command]
fn box_close(id: Option<String>) {
    boxes::close(id.as_deref());
}
/// Seals the files of a lock under new names; `[{ folder, file, now }]`
#[tauri::command(async)]
fn box_seal_files(
    state: State<'_, AppState>,
    id: String,
    files: Vec<(String, String)>,
    new_names: bool,
) -> Result<Vec<Value>, String> {
    boxes::seal_files(&state.data_dir, &id, &files, new_names)
}
/// Makes the files of an open lock ordinary ones again; `(folder, name now, name before)`
#[tauri::command(async)]
fn box_free_files(
    state: State<'_, AppState>,
    id: String,
    files: Vec<(String, String, String)>,
) -> Result<Vec<Value>, String> {
    boxes::free_files(&state.data_dir, &id, &files)
}
/// Deletes the files of a lock that is thrown away
#[tauri::command(async)]
fn box_drop_files(state: State<'_, AppState>, id: String) -> Result<usize, String> {
    boxes::drop_files(&state.data_dir, &id)
}
/// What got a lock is gone from the search index too, not only marked as deleted in its file
#[tauri::command]
fn box_forget_search(state: State<'_, AppState>) {
    state.search.start_over();
}
/// The older copies of the data: their names, one of them, and one written back
#[tauri::command(async)]
fn box_copies(state: State<'_, AppState>) -> Vec<String> {
    boxes::copies(&state.data_dir)
}
#[tauri::command(async)]
fn box_copy_read(state: State<'_, AppState>, name: String) -> Result<Option<Value>, String> {
    boxes::read_copy(&state.data_dir, &name)
}
#[tauri::command(async)]
fn box_copy_write(state: State<'_, AppState>, name: String, data: Value) -> Result<(), String> {
    let _guard = state.save_lock.lock().map_err(e2s)?;
    boxes::write_copy(&state.data_dir, &name, &data)
}

/// Opens one of the user's own web apps (2.7, e.g. a university portal) in its own window.
#[tauri::command]
async fn webapp_open(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    name: String,
    url: String,
) -> Result<(), String> {
    privacy_refuses(&state)?;
    let dir = state.data_dir.clone();
    #[cfg(target_os = "windows")]
    let args = WV2_ARGS;
    #[cfg(not(target_os = "windows"))]
    let args = "";
    reader::open_web_app(&app, &id, &name, &url, dir, args)?;
    privacy_protect_new(&app, &state);
    Ok(())
}

/// Sequence ID (seqid.rs): submits a sequence to NCBI BLAST: `{ rid, rtoe, database }`.
#[tauri::command]
async fn seq_blast_put(seq: String, database: String, email: String) -> Result<Value, String> {
    off_the_pool(move || seqid::blast_put(&seq, &database, &email)).await
}
/// Sequence ID (3.0.1 test 5): tries the whole BLAST chain against NCBI and reports each step.
/// Takes about half a minute, most of it NCBI's own ten-second rule between requests.
#[tauri::command(async)]
async fn seq_blast_check(email: String) -> Result<Value, String> {
    off_the_pool(move || Ok::<Value, String>(seqid::blast_check(&email))).await
}

/// Checks a BLAST search: `{ status, wait }` (at most once a minute per search reaches NCBI).
#[tauri::command]
async fn seq_blast_status(rid: String) -> Result<Value, String> {
    off_the_pool(move || seqid::blast_status(&rid)).await
}
/// A finished BLAST search's hits: `{ queryLen, hits }`.
#[tauri::command]
async fn seq_blast_result(state: State<'_, AppState>, rid: String) -> Result<Value, String> {
    let data = state.data_dir.clone();
    off_the_pool(move || seqid::blast_result(&data, &rid)).await
}
/// One hit's alignments from a finished search (3.0.1 test 4), or null when they are not kept.
#[tauri::command]
async fn seq_alignments(
    state: State<'_, AppState>,
    rid: String,
    hit: usize,
) -> Result<Value, String> {
    let data = state.data_dir.clone();
    off_the_pool(move || seqid::alignments_of(&data, &rid, hit)).await
}
/// Lineages for taxon ids: `{ taxid: [{ rank, name, taxid }] }`.
#[tauri::command]
async fn seq_taxonomy(ids: Vec<u64>, email: String) -> Result<Value, String> {
    off_the_pool(move || seqid::taxonomy(&ids, &email)).await
}

/// Starts the separate YouTube player process if it is not running (player.rs).
#[tauri::command]
fn player_start(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    state.player.start(&app)
}

/// Sends one message to the separate player: `{ kind: "load" | "post" | "stop" | "show" | "ping", .. }`.
#[tauri::command]
fn player_send(state: State<'_, AppState>, msg: Value) -> Result<(), String> {
    let kind = msg.get("kind").and_then(Value::as_str).unwrap_or("");
    if !["load", "post", "stop", "show", "ping"].contains(&kind) {
        return Err("not a player message".into());
    }
    // the player only ever loads YouTube's own embedded player
    if kind == "load"
        && !msg
            .get("src")
            .and_then(Value::as_str)
            .is_some_and(|s| s.starts_with("https://www.youtube-nocookie.com/embed/"))
    {
        return Err("the player only plays YouTube".into());
    }
    state.player.send(&msg)
}

/// Whether the separate player is connected.
#[tauri::command]
fn player_status(state: State<'_, AppState>) -> bool {
    state.player.connected()
}

/// Every song of a YouTube playlist the user is playing: `{ ids, titles, complete }`.
/// First read in a hidden in-app window (ytlist.rs), which gets past YouTube's first 100;
/// the direct request (online.rs) is the fallback; the longer list wins.
/// What the playlist reader is doing (ytlist.rs), for the player's "Reading…" line
#[tauri::command]
fn youtube_playlist_progress() -> Value {
    ytlist::progress()
}
#[tauri::command]
async fn youtube_playlist(app: AppHandle, list: String) -> Result<Value, String> {
    #[cfg(target_os = "windows")]
    let args = WV2_ARGS;
    #[cfg(not(target_os = "windows"))]
    let args = "";
    let l = list.clone();
    let browser = off_the_pool(move || ytlist::read(&app, &l, args)).await;
    let count = |v: &Value| v.get("ids").and_then(Value::as_array).map_or(0, Vec::len);
    if let Ok(v) = &browser {
        if v.get("complete").and_then(Value::as_bool) == Some(true) {
            return browser;
        }
    }
    let direct = off_the_pool(move || online::youtube_playlist(&list)).await;
    match (browser, direct) {
        (Ok(b), Ok(d)) => Ok(if count(&d) > count(&b) { d } else { b }),
        (Ok(b), Err(_)) => Ok(b),
        (Err(_), Ok(d)) => Ok(d),
        // the window reader's message says where it got stuck, so it comes first (2.7 test 2)
        (Err(b), Err(d)) => Err(format!("{b} The direct read also failed: {d}")),
    }
}

/// Titles of the songs in a YouTube playlist the user is playing: `{ videoId: title }`.
#[tauri::command]
async fn youtube_titles(ids: Vec<String>) -> Result<Value, String> {
    off_the_pool(move || Ok(online::youtube_titles(&ids))).await
}

/// Downloads a free file from a search result into the Library, telling the page how far it is
/// with `download-progress` events `{ id, got, total }`.
#[tauri::command]
async fn online_download(
    app: AppHandle,
    state: State<'_, AppState>,
    ask: online::DownloadAsk,
) -> Result<Value, String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        online::download(&dir, &ask, &|got, total| {
            let _ = app.emit(
                "download-progress",
                json!({ "id": ask.id, "got": got, "total": total }),
            );
        })
    })
    .await
}

/// Stops a download that is running.
#[tauri::command]
fn online_download_stop(id: String) {
    online::download_stop(&id);
}

/// Opens the system's own terminal in its own window: PowerShell on Windows (with `admin`,
/// through the normal Windows permission prompt), Terminal on macOS. The command line is
/// fixed here: nothing from the page or the user's data is ever passed to a shell, and the app
/// itself never runs commands through it.
#[tauri::command(async)]
fn open_terminal(admin: bool) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let spawned = {
        use std::os::windows::process::CommandExt;
        const CREATE_NEW_CONSOLE: u32 = 0x0000_0010;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        // the full path, so a file named powershell.exe somewhere else can never be picked up
        let root = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
        let exe = PathBuf::from(root).join("System32\\WindowsPowerShell\\v1.0\\powershell.exe");
        let mut cmd = std::process::Command::new(&exe);
        if admin {
            // Start-Process -Verb RunAs is what shows the Windows "allow this app" prompt
            cmd.args(["-NoProfile", "-WindowStyle", "Hidden", "-Command"])
                .arg(format!(
                    "Start-Process -FilePath '{}' -Verb RunAs",
                    exe.display()
                ))
                .creation_flags(CREATE_NO_WINDOW);
        } else {
            cmd.creation_flags(CREATE_NEW_CONSOLE);
        }
        cmd.spawn()
    };
    #[cfg(target_os = "macos")]
    let spawned = {
        if admin {
            return Err("On a Mac, open Terminal and type sudo before a command that needs administrator rights.".into());
        }
        std::process::Command::new("/usr/bin/open")
            .args(["-a", "Terminal"])
            .spawn()
    };
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let spawned: std::io::Result<std::process::Child> = {
        let _ = admin;
        Err(std::io::Error::new(
            std::io::ErrorKind::Unsupported,
            "opening a terminal is only set up for Windows and macOS",
        ))
    };
    match spawned {
        Ok(mut child) => {
            // reap the launcher when it ends, so no finished process is left hanging on us
            std::thread::spawn(move || {
                let _ = child.wait();
            });
            Ok(())
        }
        Err(e) => Err(format!("Could not open the terminal: {e}")),
    }
}

// ---------------------------------------------------------------- backups

#[tauri::command]
async fn backup_list(state: State<'_, AppState>) -> Result<Vec<Value>, String> {
    Ok(backup::list(&state.data_dir))
}

/// Makes a backup now. Returns its file name.
#[tauri::command]
async fn backup_now(state: State<'_, AppState>) -> Result<Option<String>, String> {
    let _guard = state.save_lock.lock().map_err(e2s)?;
    backup::create(&state.data_dir, backup::Kind::Manual, SystemTime::now())
}

fn after_restore(state: &AppState, restored: Value) {
    state.read_only.store(false, Ordering::Relaxed);
    state.search.submit(restored);
}

/// Puts one of the app's backups back. The page reloads afterwards.
#[tauri::command]
async fn backup_restore(state: State<'_, AppState>, name: String) -> Result<(), String> {
    let _guard = state.save_lock.lock().map_err(e2s)?;
    let restored = backup::restore_named(&state.data_dir, &name, SystemTime::now())?;
    after_restore(&state, restored);
    Ok(())
}

/// Lets the user pick a backup file from anywhere and restores it. `false` when they cancel.
#[tauri::command]
async fn backup_import(app: AppHandle, state: State<'_, AppState>) -> Result<bool, String> {
    let picked = pick_files(&app, "Restore from a backup file", "Backups", &["json"]);
    let Some(file) = picked.first() else {
        return Ok(false);
    };
    let _guard = state.save_lock.lock().map_err(e2s)?;
    let restored = backup::restore_from_path(&state.data_dir, file, SystemTime::now())?;
    after_restore(&state, restored);
    Ok(true)
}

/// Saves everything (data, library, pictures, music) as one zip the user picks a place for.
/// Returns how many files went in, or `None` when they cancel.
#[tauri::command]
async fn export_everything(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
) -> Result<Option<usize>, String> {
    #[cfg(feature = "e2e")]
    let canned = std::env::var("CAL_TEST_SAVE_DIR")
        .ok()
        .map(|d| PathBuf::from(d).join(&name));
    #[cfg(not(feature = "e2e"))]
    let canned: Option<PathBuf> = None;
    let dest = canned.or_else(|| {
        let mut d = app
            .dialog()
            .file()
            .set_file_name(&name)
            .add_filter("Zip archive", &["zip"]);
        if let Ok(dir) = app.path().download_dir() {
            d = d.set_directory(dir);
        }
        d.blocking_save_file().and_then(|f| f.into_path().ok())
    });
    let Some(dest) = dest else { return Ok(None) };
    // hold the lock so the data file is not swapped mid-copy
    let _guard = state.save_lock.lock().map_err(e2s)?;
    let count = backup::export_zip(&state.data_dir, &dest)?;
    #[cfg(not(feature = "e2e"))]
    let _ = app.opener().reveal_item_in_dir(&dest);
    Ok(Some(count))
}

#[tauri::command(async)]
fn open_data_folder(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    let _ = fs::create_dir_all(&state.data_dir);
    app.opener()
        .open_path(state.data_dir.to_string_lossy(), None::<&str>)
        .map_err(e2s)
}

// ---------------------------------------------------------------- sharing

#[tauri::command(async)]
fn copy_text(app: AppHandle, text: String) -> Result<(), String> {
    app.clipboard().write_text(text).map_err(e2s)
}

#[tauri::command(async)]
fn copy_image(app: AppHandle, png: String) -> Result<(), String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(png)
        .map_err(e2s)?;
    let img = tauri::image::Image::from_bytes(&bytes).map_err(e2s)?;
    app.clipboard().write_image(&img).map_err(e2s)
}

#[derive(Serialize)]
struct Picked {
    name: String,
    text: String,
}

/// Paths for a file picker: the real dialog, or canned paths in scripted test runs
fn pick_files(app: &AppHandle, title: &str, filter: &str, exts: &[&str]) -> Vec<PathBuf> {
    #[cfg(feature = "e2e")]
    if let Ok(p) = std::env::var(match filter {
        "Music" => "CAL_TEST_PICK_MUSIC",
        "Pictures and videos" => "CAL_TEST_PICK_MEDIA",
        "Any file" => "CAL_TEST_PICK_LIBRARY",
        "Backups" => "CAL_TEST_PICK_BACKUP",
        "Programs" => "CAL_TEST_PICK_APP",
        "Files to encrypt" => "CAL_TEST_PICK_VAULT",
        "Locked files" => "CAL_TEST_PICK_HWLOCK",
        "Speech models" => "CAL_TEST_PICK_MODEL",
        "Helium share files" => "CAL_TEST_PICK_SHARE",
        "Live2D Cubism Core" => "CAL_TEST_PICK_L2DCORE",
        "Live2D models" => "CAL_TEST_PICK_L2DMODEL",
        "Trello board exports" => "CAL_TEST_PICK_TRELLO",
        _ => "CAL_TEST_PICK_ICS",
    }) {
        return p
            .split('|')
            .filter(|s| !s.is_empty())
            .map(PathBuf::from)
            .collect();
    }
    let mut d = app.dialog().file().set_title(title);
    if !exts.is_empty() {
        d = d.add_filter(filter, exts);
    }
    d.blocking_pick_files()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|f| f.into_path().ok())
        .collect()
}

/// A folder from the system dialog, or a canned one in scripted test runs.
fn pick_folder(app: &AppHandle, title: &str) -> Option<PathBuf> {
    pick_folder_for(app, title, "CAL_TEST_PICK_PROJECT")
}

/// `pick_folder` with its own stand-in folder in scripted test runs.
fn pick_folder_for(app: &AppHandle, title: &str, _test_var: &str) -> Option<PathBuf> {
    #[cfg(feature = "e2e")]
    if let Ok(p) = std::env::var(_test_var) {
        return (!p.is_empty()).then(|| PathBuf::from(p));
    }
    app.dialog()
        .file()
        .set_title(title)
        .blocking_pick_folder()
        .and_then(|f| f.into_path().ok())
}

#[tauri::command]
async fn save_file(
    app: AppHandle,
    name: String,
    text: Option<String>,
    data_url: Option<String>,
) -> Result<Option<String>, String> {
    let ext = Path::new(&name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("txt")
        .to_lowercase();
    let label = match ext.as_str() {
        "ics" => "Calendar file",
        "png" => "Image",
        "json" => "Backup",
        "helium" => "Helium share file",
        "helium-enc" => "Helium share file (password)",
        _ => "File",
    };
    let path: Option<PathBuf> = {
        #[cfg(feature = "e2e")]
        let canned = std::env::var("CAL_TEST_SAVE_DIR")
            .ok()
            .map(|d| PathBuf::from(d).join(&name));
        #[cfg(not(feature = "e2e"))]
        let canned: Option<PathBuf> = None;
        canned.or_else(|| {
            let mut d = app
                .dialog()
                .file()
                .set_file_name(&name)
                .add_filter(label, &[ext.as_str()]);
            if let Ok(dir) = app.path().download_dir() {
                d = d.set_directory(dir);
            }
            d.blocking_save_file().and_then(|f| f.into_path().ok())
        })
    };
    let Some(path) = path else { return Ok(None) };
    let bytes = match data_url {
        Some(d) => base64::engine::general_purpose::STANDARD
            .decode(d.split_once(',').map(|x| x.1).unwrap_or(&d))
            .map_err(e2s)?,
        None => text.unwrap_or_default().into_bytes(),
    };
    fs::write(&path, bytes).map_err(e2s)?;
    #[cfg(not(feature = "e2e"))]
    let _ = app.opener().reveal_item_in_dir(&path);
    Ok(Some(path.to_string_lossy().into_owned()))
}

#[tauri::command]
async fn import_ics(app: AppHandle) -> Result<Vec<Picked>, String> {
    Ok(
        pick_files(&app, "Import a calendar file", "Calendar files", &["ics"])
            .into_iter()
            .filter(|p| {
                fs::metadata(p)
                    .map(|m| m.len() < 20 * 1024 * 1024)
                    .unwrap_or(false)
            })
            .filter_map(|p| {
                let text = fs::read_to_string(&p).ok()?;
                let name = p.file_stem()?.to_string_lossy().into_owned();
                Some(Picked { name, text })
            })
            .collect(),
    )
}

/// A Trello board export (JSON) for the importer (2.8c item 16): one file, at most 20 MB.
#[tauri::command]
async fn import_trello(app: AppHandle) -> Result<Option<Picked>, String> {
    const MAX: u64 = 20 * 1024 * 1024;
    let Some(p) = pick_files(
        &app,
        "Import a Trello board",
        "Trello board exports",
        &["json"],
    )
    .into_iter()
    .next() else {
        return Ok(None);
    };
    let len = fs::metadata(&p)
        .map_err(|_| "That file could not be opened.")?
        .len();
    if len > MAX {
        return Err("That file is over 20 MB, too big for a board export.".into());
    }
    let text = fs::read_to_string(&p)
        .map_err(|_| "That file is not text (a Trello export is a .json file).")?;
    let name = p
        .file_stem()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    Ok(Some(Picked { name, text }))
}

/// The Markdown files of a folder the user picks (2.8c item 16, Obsidian vaults too):
/// `{ folder, files: [{ path, text }], skipped, stopped }`, read by importfolder.rs.
#[tauri::command]
async fn import_markdown_folder(app: AppHandle) -> Result<Value, String> {
    let Some(folder) = pick_folder_for(
        &app,
        "Import a folder of Markdown notes",
        "CAL_TEST_PICK_MDFOLDER",
    ) else {
        return Ok(Value::Null);
    };
    off_the_pool(move || {
        importfolder::read(&folder).and_then(|r| serde_json::to_value(r).map_err(|e| e.to_string()))
    })
    .await
}

// ---------------------------------------------------------------- code blocks and VS Code (2.7)

/// Where code blocks are put for VS Code: a folder of Helium's own in the system temp folder
fn code_dir() -> PathBuf {
    std::env::temp_dir().join("HeliumCode")
}
/// A file name we write: letters, digits, space, - _ ., at most 60 characters, and the extension
fn code_file_name(name: &str, ext: &str) -> Option<String> {
    let ext_ok =
        !ext.is_empty() && ext.len() <= 8 && ext.chars().all(|c| c.is_ascii_alphanumeric());
    let stem: String = name
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || " -_".contains(c) {
                c
            } else {
                '_'
            }
        })
        .take(60)
        .collect();
    let stem = stem.trim();
    (ext_ok && !stem.is_empty()).then(|| format!("{stem}.{ext}"))
}
/// Writes a code block to a file and opens it in VS Code (its vscode:// link), or in the
/// program the computer uses for that kind of file when VS Code is not installed. Returns the path.
#[tauri::command]
async fn code_to_vscode(
    app: AppHandle,
    name: String,
    ext: String,
    text: String,
) -> Result<String, String> {
    use tauri_plugin_opener::OpenerExt;
    let file =
        code_file_name(&name, &ext).ok_or("That code block cannot be saved under that name.")?;
    if text.len() > 20 * 1024 * 1024 {
        return Err("That code block is too large.".into());
    }
    let dir = code_dir();
    fs::create_dir_all(&dir).map_err(e2s)?;
    let path = dir.join(file);
    fs::write(&path, text.as_bytes()).map_err(e2s)?;
    #[cfg(feature = "e2e")]
    if std::env::var_os("CAL_TEST_NO_OPEN").is_some() {
        return Ok(path.to_string_lossy().into_owned());
    }
    let p = path.to_string_lossy().replace('\\', "/");
    let url = format!(
        "vscode://file/{}",
        if p.starts_with('/') {
            p.trim_start_matches('/').to_string()
        } else {
            p.clone()
        }
    );
    if app.opener().open_url(&url, None::<&str>).is_err() {
        app.opener()
            .open_path(path.to_string_lossy(), None::<&str>)
            .map_err(e2s)?;
    }
    Ok(path.to_string_lossy().into_owned())
}
/// Reads back a code block's file after editing it in VS Code (only files in Helium's code folder)
#[tauri::command]
async fn code_from_vscode(path: String) -> Result<String, String> {
    let p = PathBuf::from(&path);
    let dir = code_dir();
    let inside = p.parent().is_some_and(|d| d == dir) && p.file_name().is_some();
    if !inside {
        return Err("That file is not one Helium opened in VS Code.".into());
    }
    let meta = fs::metadata(&p)
        .map_err(|_| "The file is gone (it may have been moved or deleted).".to_string())?;
    if meta.len() > 20 * 1024 * 1024 {
        return Err("That file is too large.".into());
    }
    fs::read_to_string(&p).map_err(e2s)
}

// ---- Library › Code (code.rs): a folder of code files edited with Monaco ----
// `project`: a project id (2.8c item 24) to work in that project's folder instead of Helium's own.
fn code_place(state: &State<'_, AppState>, project: Option<&str>) -> Result<code::Place, String> {
    match project.filter(|p| !p.is_empty()) {
        None => Ok(code::Place::helium(&state.data_dir)),
        Some(id) => {
            let (p, root) = projects::resolve(&state.data_dir, id, "")?;
            Ok(code::Place::project(&state.data_dir, &p.id, root))
        }
    }
}
#[tauri::command]
async fn code_list(state: State<'_, AppState>, project: Option<String>) -> Result<Value, String> {
    let r = code_place(&state, project.as_deref())?;
    off_the_pool(move || code::list(&r)).await
}
#[tauri::command]
async fn code_read(
    state: State<'_, AppState>,
    project: Option<String>,
    path: String,
) -> Result<String, String> {
    let r = code_place(&state, project.as_deref())?;
    off_the_pool(move || code::read(&r, &path)).await
}
#[tauri::command]
async fn code_write(
    state: State<'_, AppState>,
    project: Option<String>,
    path: String,
    text: String,
) -> Result<(), String> {
    let r = code_place(&state, project.as_deref())?;
    off_the_pool(move || code::write(&r, &path, &text)).await
}
#[tauri::command]
async fn code_create(
    state: State<'_, AppState>,
    project: Option<String>,
    path: String,
    dir: bool,
) -> Result<(), String> {
    let r = code_place(&state, project.as_deref())?;
    off_the_pool(move || code::create(&r, &path, dir)).await
}
#[tauri::command]
async fn code_rename(
    state: State<'_, AppState>,
    project: Option<String>,
    from: String,
    to: String,
) -> Result<(), String> {
    let r = code_place(&state, project.as_deref())?;
    off_the_pool(move || code::rename(&r, &from, &to)).await
}
/// Returns the name it is kept under in the trash, for undo
#[tauri::command]
async fn code_delete(
    state: State<'_, AppState>,
    project: Option<String>,
    path: String,
) -> Result<String, String> {
    let r = code_place(&state, project.as_deref())?;
    off_the_pool(move || code::delete(&r, &path)).await
}
#[tauri::command]
async fn code_undelete(
    state: State<'_, AppState>,
    project: Option<String>,
    kept: String,
    path: String,
) -> Result<(), String> {
    let r = code_place(&state, project.as_deref())?;
    off_the_pool(move || code::undelete(&r, &kept, &path)).await
}
/// Opens the code folder (or one file in it) in VS Code; refused while the workspace lock is on,
/// because the files are sealed on disk then
#[tauri::command]
async fn code_open_vscode(
    app: AppHandle,
    state: State<'_, AppState>,
    project: Option<String>,
    path: Option<String>,
) -> Result<String, String> {
    use tauri_plugin_opener::OpenerExt;
    // a project folder: its files are plain, so VS Code is started directly (devlinks.rs)
    if let Some(id) = project.filter(|p| !p.is_empty()) {
        let (_, shown) = projects::resolve(&state.data_dir, &id, path.as_deref().unwrap_or(""))?;
        let v = project_open_vscode(state, id, path, None).await?;
        if v.get("missing").is_some() {
            return Err(v["message"]
                .as_str()
                .unwrap_or("VS Code does not seem to be installed.")
                .to_string());
        }
        return Ok(shown.to_string_lossy().into_owned());
    }
    if lock::enabled() {
        return Err("With the workspace lock on, your code files are encrypted on disk, so VS Code would only see scrambled text. Edit them here, or turn the lock off in Settings › Privacy.".into());
    }
    let r = code::root(&state.data_dir);
    fs::create_dir_all(&r).map_err(e2s)?;
    let target = match path.as_deref().filter(|p| !p.is_empty()) {
        Some(p) => code::resolve(&r, p)?,
        None => r.clone(),
    };
    let shown = target.to_string_lossy().into_owned();
    #[cfg(feature = "e2e")]
    if std::env::var_os("CAL_TEST_NO_OPEN").is_some() {
        return Ok(shown);
    }
    let p = shown.replace('\\', "/");
    let url = format!("vscode://file/{}", p.trim_start_matches('/'));
    app.opener()
        .open_url(&url, None::<&str>)
        .map_err(|_| "VS Code did not open. Is it installed?".to_string())?;
    Ok(shown)
}

/// The attachments of an item, packed for a share file (share.rs)
#[tauri::command]
async fn share_pack(state: State<'_, AppState>, files: Vec<String>) -> Result<Value, String> {
    let dir = media_dir(&state);
    off_the_pool(move || Ok(share::pack(&dir, &files, media_kind))).await
}
/// One attachment from a share file into the media folder: `{ file, kind }` or null
#[tauri::command]
async fn share_unpack(
    state: State<'_, AppState>,
    name: String,
    data: String,
) -> Result<Option<Value>, String> {
    let dir = media_dir(&state);
    off_the_pool(move || share::unpack(&dir, &name, &data, media_stamp(), media_kind)).await
}

/// "YouTube in Discord window shares" (reroute.rs): start (mute: mute WebView2's own sessions too)
#[tauri::command]
async fn reroute_start(mute: bool) -> Result<(), String> {
    off_the_pool(move || reroute::start(mute)).await
}
#[tauri::command]
async fn reroute_stop() {
    let _ = off_the_pool(|| {
        reroute::stop();
        Ok::<(), String>(())
    })
    .await;
}
/// `{ running, supported, frames, error }`
#[tauri::command]
fn reroute_status() -> Value {
    reroute::status()
}

/// NASA ADS (online.rs): whether a token is kept; keep one; forget it
#[tauri::command]
fn ads_token_status() -> bool {
    online::ads_token().is_some()
}
#[tauri::command]
fn ads_token_set(token: String) -> Result<(), String> {
    let token = Zeroizing::new(token);
    online::ads_set_token(&token)
}
#[tauri::command]
fn ads_token_forget() {
    online::ads_forget();
}

// ---- Live2D (live2d.rs, decision 019) ----
#[tauri::command]
fn live2d_status(state: State<'_, AppState>) -> Value {
    live2d::core_status(&state.data_dir)
}
/// Picks the user's live2dcubismcore.min.js and copies it in; returns its SHA-256, or null if none picked
#[tauri::command]
async fn live2d_add_core(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<String>, String> {
    let data = state.data_dir.clone();
    off_the_pool(move || {
        let Some(p) = pick_files(
            &app,
            "Choose Live2D Cubism Core for Web (live2dcubismcore.min.js)",
            "Live2D Cubism Core",
            &["js"],
        )
        .into_iter()
        .next() else {
            return Ok(None);
        };
        live2d::add_core(&data, &p).map(Some)
    })
    .await
}
#[tauri::command]
fn live2d_remove_core(state: State<'_, AppState>) {
    live2d::remove_core(&state.data_dir);
}
/// Picks a model's .model3.json and copies its folder in; returns "<name>/<file>", or null
#[tauri::command]
async fn live2d_import_model(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<String>, String> {
    let data = state.data_dir.clone();
    off_the_pool(move || {
        let Some(p) = pick_files(
            &app,
            "Choose the Live2D model's .model3.json",
            "Live2D models",
            &["json"],
        )
        .into_iter()
        .next() else {
            return Ok(None);
        };
        live2d::import_model(&data, &p).map(Some)
    })
    .await
}

/// Share files (share.rs): picks `.helium` and `.helium-enc` files to bring in: [{ name, text }]
#[tauri::command]
async fn import_share(app: AppHandle) -> Result<Vec<Picked>, String> {
    Ok(pick_files(
        &app,
        "Open a Helium share file",
        "Helium share files",
        &["helium", "helium-enc"],
    )
    .into_iter()
    .filter(|p| {
        fs::metadata(p)
            .map(|m| (m.len() as usize) < share::MAX_BYTES * 2)
            .unwrap_or(false)
    })
    .filter_map(|p| {
        let text = fs::read_to_string(&p).ok()?;
        let name = p.file_name()?.to_string_lossy().into_owned();
        Some(Picked { name, text })
    })
    .collect())
}
/// Seals a share file's JSON with its own password
#[tauri::command]
async fn share_seal(text: String, password: String) -> Result<String, String> {
    let (text, password) = (Zeroizing::new(text), Zeroizing::new(password));
    off_the_pool(move || share::seal(&text, &password)).await
}
/// Opens a sealed share file: its JSON, or null for a wrong password
#[tauri::command]
async fn share_open(text: String, password: String) -> Result<Option<String>, String> {
    let password = Zeroizing::new(password);
    off_the_pool(move || share::open(&text, &password)).await
}

// ---------------------------------------------------------------- notifications & settings

/// An OS notification. While Stream privacy is on it says only "Notification", or is held until
/// Private goes off (privacy.rs), whatever the page sent: a bug in the page cannot leak it.
#[tauri::command(async)]
fn notify(
    app: AppHandle,
    state: State<'_, AppState>,
    title: String,
    body: String,
) -> Result<(), String> {
    match state.privacy.notice(title, body) {
        privacy::Notice::Held => Ok(()),
        privacy::Notice::Show { title, body } => show_notification(&app, title, body),
    }
}
fn show_notification(app: &AppHandle, title: String, body: String) -> Result<(), String> {
    // 3.0.1 test 4: never a blank notification. Every caller sends its own words; this is the
    // net under a page bug, so the person still learns something happened.
    let title = if title.trim().is_empty() {
        "Helium Workspace".to_string()
    } else {
        title
    };
    let body = if body.trim().is_empty() {
        "Open Helium Workspace to see it.".to_string()
    } else {
        body
    };
    #[cfg(feature = "e2e")]
    if let Ok(mut l) = NOTIFY_LOG.lock() {
        l.push((title.clone(), body.clone()));
    }
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(e2s)
}
/// Scripted tests only: every OS notification payload sent, as sent.
#[cfg(feature = "e2e")]
static NOTIFY_LOG: Mutex<Vec<(String, String)>> = Mutex::new(Vec::new());

// ---------------------------------------------------------------- Stream privacy (privacy.rs, 2.9)

/// Refuses to open another Helium window while Private is on: it would show whatever it shows.
fn privacy_refuses(state: &AppState) -> Result<(), String> {
    if state.privacy.is_on() {
        return Err("Private is on: Helium's other windows stay hidden while you stream. Turn Private off to open this.".into());
    }
    Ok(())
}
/// Hides (on) or shows again (off) everything native that the page cannot censor: Watch tabs,
/// web app and reader windows, Helium Player. Sets content protection on every window.
fn privacy_apply_native(app: &AppHandle, on: bool, hide_from_capture: bool) {
    let state = app.state::<AppState>();
    if on {
        #[cfg(feature = "watch")]
        watch::hide_all(app); // all of them: the page shows the ones that are safe again
        for (label, w) in app.webview_windows() {
            if (label == "reader" || label.starts_with("web-")) && w.is_visible().unwrap_or(false) {
                let _ = w.hide();
                state.privacy.hid(label);
            }
        }
        let _ = state.player.send(&serde_json::json!({ "kind": "hide" }));
    } else {
        for label in state.privacy.take_hid() {
            if let Some(w) = app.get_webview_window(&label) {
                let _ = w.show();
            }
        }
        let _ = state.player.send(&serde_json::json!({ "kind": "unhide" }));
        for (t, b) in state.privacy.take_held() {
            let _ = show_notification(app, t, b);
        }
    }
    for (_, w) in app.webview_windows() {
        let _ = w.set_content_protected(hide_from_capture);
    }
}
fn privacy_answer(state: &AppState) -> Value {
    let s = state.privacy.get();
    let mut v = serde_json::to_value(&s).unwrap_or_else(|_| serde_json::json!({ "on": true }));
    v["held"] = serde_json::json!(state.privacy.held_count());
    v["hotkeyOk"] = serde_json::json!(privacy_hotkey_ok(state));
    v
}
fn privacy_hotkey_ok(state: &AppState) -> bool {
    state
        .privacy_key
        .lock()
        .map(|k| k.is_some())
        .unwrap_or(false)
}
/// Registers the hotkey in the settings, letting go of the one before. Fails with a plain message
/// when another program holds the combination (the old one is then kept).
fn privacy_register(app: &AppHandle, text: &str) -> Result<String, String> {
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};
    let state = app.state::<AppState>();
    let canon = privacy::parse_hotkey(text)?;
    let new: Shortcut = canon
        .parse()
        .map_err(|e| format!("That shortcut cannot be used: {e}"))?;
    if new == capture_shortcut() {
        return Err("Ctrl + Alt + H is quick capture's. Choose another.".into());
    }
    let keys = app.global_shortcut();
    let mut held = state.privacy_key.lock().map_err(e2s)?;
    if held.as_ref() == Some(&new) {
        return Ok(text.trim().to_string());
    }
    keys.register(new).map_err(|e| {
        eprintln!("could not register the Private hotkey: {e}");
        format!("Another program is already using {}.", text.trim())
    })?;
    if let Some(old) = held.take() {
        let _ = keys.unregister(old);
    }
    *held = Some(new);
    Ok(text.trim().to_string())
}
fn privacy_register_hotkey(app: &AppHandle) {
    let hotkey = app.state::<AppState>().privacy.get().hotkey;
    if let Err(e) = privacy_register(app, &hotkey) {
        eprintln!("Private hotkey not registered: {e}");
    }
}
fn is_privacy_shortcut(app: &AppHandle, s: &tauri_plugin_global_shortcut::Shortcut) -> bool {
    app.state::<AppState>()
        .privacy_key
        .lock()
        .map(|k| k.as_ref() == Some(s))
        .unwrap_or(false)
}
/// The hotkey, from any program: on at once (never off), native windows hidden, the page told.
fn privacy_on_now(app: &AppHandle) {
    let state = app.state::<AppState>();
    let mut s = state.privacy.get();
    if !s.on {
        s.on = true;
        state.privacy.set(s.clone());
        if let Err(e) = privacy::write(&state.data_dir, &s) {
            eprintln!("Private is on, but could not be saved: {e}");
        }
    }
    privacy_apply_native(app, true, s.hide_from_capture);
    let _ = app.emit_to("main", "privacy-on", privacy_answer(&state));
}

#[tauri::command]
fn privacy_get(state: State<'_, AppState>) -> Value {
    privacy_answer(&state)
}
/// Changes the switch or its settings. Turning on is applied before it is saved; if saving fails
/// it stays on (fail closed) and says so. Turning off fails if it cannot be saved.
#[tauri::command]
fn privacy_set(
    app: AppHandle,
    state: State<'_, AppState>,
    s: privacy::Settings,
) -> Result<Value, String> {
    let before = state.privacy.get();
    let mut s = s;
    if s.hotkey.trim() != before.hotkey.trim() {
        s.hotkey = privacy_register(&app, &s.hotkey)?;
    }
    if s.on {
        state.privacy.set(s.clone());
        privacy_apply_native(&app, true, s.hide_from_capture);
        privacy::write(&state.data_dir, &s)
            .map_err(|e| format!("Private is on, but could not be saved for next time ({e})."))?;
    } else {
        privacy::write(&state.data_dir, &s)
            .map_err(|e| format!("Private stays on: the setting could not be saved ({e})."))?;
        state.privacy.set(s.clone());
        if before.on {
            privacy_apply_native(&app, false, s.hide_from_capture);
        } else {
            for (_, w) in app.webview_windows() {
                let _ = w.set_content_protected(s.hide_from_capture);
            }
        }
    }
    Ok(privacy_answer(&state))
}

#[tauri::command(async)]
fn apply_settings(app: AppHandle, state: State<'_, AppState>, p: Value) -> Result<(), String> {
    state
        .close_to_tray
        .store(!is_false(&p, "closeToTray"), Ordering::Relaxed);
    if let Some(w) = app.get_window("main") {
        let theme = match p.get("theme").and_then(|t| t.as_str()) {
            Some("light") => Some(tauri::Theme::Light),
            Some("system") => None,
            _ => Some(tauri::Theme::Dark),
        };
        let _ = w.set_theme(theme);
        let light = theme == Some(tauri::Theme::Light)
            || (theme.is_none() && w.theme().ok() == Some(tauri::Theme::Light));
        let (r, g, b) = if light { LIGHT_BG } else { DARK_BG };
        let _ = w.set_background_color(Some(tauri::window::Color(r, g, b, 255)));
    }
    // the zoom belongs to the page, not to the window
    if let Some(w) = main_webview(&app) {
        if let Some(z) = p.get("zoom").and_then(|z| z.as_f64()) {
            if (0.7..=1.6).contains(&z) {
                let _ = w.set_zoom(z);
            }
        }
    }
    Ok(())
}

#[tauri::command(async)]
fn get_login(app: AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or(false)
}

#[tauri::command(async)]
fn set_login(app: AppHandle, state: State<'_, AppState>, on: bool) -> bool {
    let _ = if on {
        app.autolaunch().enable()
    } else {
        app.autolaunch().disable()
    };
    let now = app.autolaunch().is_enabled().unwrap_or(false);
    if let Some(item) = state.login_item.lock().ok().and_then(|g| g.clone()) {
        let _ = item.set_checked(now);
    }
    now
}

// ---------------------------------------------------------------- your music files

#[derive(Serialize)]
struct Track {
    id: String,
    name: String,
}

fn is_audio(name: &str) -> bool {
    Path::new(name)
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| AUDIO_EXT.contains(&e.to_lowercase().as_str()))
}
/// Only a plain file name inside the music folder, never a path
fn music_file(state: &AppState, id: &str) -> Result<PathBuf, String> {
    let name = Path::new(id)
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or("bad name")?;
    if name != id || !is_audio(name) {
        return Err("Not a music file".into());
    }
    Ok(music_dir(state).join(name))
}
fn list_music(state: &AppState) -> Vec<Track> {
    let mut names: Vec<String> = fs::read_dir(music_dir(state))
        .map(|rd| {
            rd.filter_map(|e| e.ok()?.file_name().into_string().ok())
                .filter(|n| is_audio(n))
                .collect()
        })
        .unwrap_or_default();
    names.sort();
    names
        .into_iter()
        .map(|id| Track {
            name: audio::track_name(&id),
            id,
        })
        .collect()
}

#[tauri::command(async)]
fn music_list(state: State<'_, AppState>) -> Vec<Track> {
    list_music(&state)
}

#[tauri::command]
async fn music_add(app: AppHandle, state: State<'_, AppState>) -> Result<Value, String> {
    let picked = pick_files(&app, "Add music", "Music", AUDIO_EXT);
    let dir = music_dir(&state);
    fs::create_dir_all(&dir).map_err(e2s)?;
    let (mut added, mut skipped) = (0u32, 0u32);
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    for p in picked {
        if fs::metadata(&p)
            .map(|m| m.len() > 60 * 1024 * 1024)
            .unwrap_or(true)
        {
            skipped += 1;
            continue;
        }
        let base: String = p
            .file_name()
            .map(|n| {
                n.to_string_lossy()
                    .chars()
                    .map(|c| {
                        if c.is_alphanumeric() || " ._()-".contains(c) {
                            c
                        } else {
                            ' '
                        }
                    })
                    .collect()
            })
            .unwrap_or_else(|| "track.mp3".into());
        if lockfiles::copy_in(
            &p,
            &dir.join(format!("{}-{}", stamp + added as u128, base.trim())),
        )
        .is_ok()
        {
            added += 1;
        }
    }
    Ok(json!({ "added": added, "skipped": skipped }))
}

// ---------------------------------------------------------------- pictures and videos on the notes space

fn media_dir(s: &AppState) -> PathBuf {
    s.data_dir.join("media")
}
fn media_kind(path: &Path) -> Option<&'static str> {
    let ext = path.extension()?.to_str()?.to_lowercase();
    if IMAGE_EXT.contains(&ext.as_str()) {
        Some("image")
    } else if VIDEO_EXT.contains(&ext.as_str()) {
        Some("video")
    } else if AUDIO_EXT.contains(&ext.as_str()) {
        Some("audio")
    } else if MODEL_EXT.contains(&ext.as_str()) {
        Some("model")
    } else {
        None
    }
}
/// Milliseconds since 1970 for a media file's name, never the same twice in one run (two files
/// with the same name saved in the same millisecond would otherwise overwrite each other)
fn media_stamp() -> u128 {
    use std::sync::atomic::{AtomicU64, Ordering};
    static LAST: AtomicU64 = AtomicU64::new(0);
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_millis() as u64);
    let mut prev = LAST.load(Ordering::Relaxed);
    loop {
        let next = now.max(prev + 1);
        match LAST.compare_exchange_weak(prev, next, Ordering::Relaxed, Ordering::Relaxed) {
            Ok(_) => return u128::from(next),
            Err(p) => prev = p,
        }
    }
}
/// Copies pictures and videos into the app's media folder; returns [{file, kind, name}]
fn import_media(state: &AppState, paths: Vec<PathBuf>) -> Result<Value, String> {
    let dir = media_dir(state);
    fs::create_dir_all(&dir).map_err(e2s)?;
    let mut out = Vec::new();
    let mut skipped = 0;
    for (i, p) in paths.into_iter().enumerate() {
        let Some(kind) = media_kind(&p) else {
            skipped += 1;
            continue;
        };
        if fs::metadata(&p)
            .map(|m| !m.is_file() || m.len() > 1024 * 1024 * 1024)
            .unwrap_or(true)
        {
            skipped += 1; // not a file, or over 1 GB
            continue;
        }
        let name = p
            .file_stem()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default();
        let base: String = p
            .file_name()
            .map(|n| {
                n.to_string_lossy()
                    .chars()
                    .map(|c| {
                        if c.is_alphanumeric() || " ._()-".contains(c) {
                            c
                        } else {
                            ' '
                        }
                    })
                    .collect()
            })
            .unwrap_or_else(|| "media".into());
        let file = format!("{}-{}", media_stamp() + i as u128, base.trim());
        if lockfiles::copy_in(&p, &dir.join(&file)).is_ok() {
            out.push(json!({ "file": file, "kind": kind, "name": name }));
        } else {
            skipped += 1;
        }
    }
    Ok(json!({ "items": out, "skipped": skipped }))
}

/// Where the media folder is, so the page can show its files
#[tauri::command(async)]
fn media_folder(state: State<'_, AppState>) -> String {
    media_dir(&state).to_string_lossy().to_string()
}

#[tauri::command]
async fn media_add(app: AppHandle, state: State<'_, AppState>) -> Result<Value, String> {
    let mut exts: Vec<&str> = IMAGE_EXT.to_vec();
    exts.extend_from_slice(VIDEO_EXT);
    exts.extend_from_slice(AUDIO_EXT);
    let picked = pick_files(
        &app,
        "Add pictures, videos or sound",
        "Pictures and videos",
        &exts,
    );
    import_media(&state, picked)
}

/// Files dropped onto the notes space from Explorer / Finder
#[tauri::command]
async fn media_add_paths(state: State<'_, AppState>, paths: Vec<String>) -> Result<Value, String> {
    import_media(&state, paths.into_iter().map(PathBuf::from).collect())
}

/// A picture or video dropped onto the notes space: the file's bytes arrive as the request body,
/// its name in the "x-name" header
#[tauri::command]
async fn media_save(
    state: State<'_, AppState>,
    request: tauri::ipc::Request<'_>,
) -> Result<Option<Value>, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("no file".into());
    };
    let raw_name = request
        .headers()
        .get("x-name")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("media");
    let name = percent_decode(raw_name);
    let Some(kind) = media_kind(Path::new(&name)) else {
        return Ok(None);
    };
    if bytes.len() > 1024 * 1024 * 1024 {
        return Ok(None);
    }
    let dir = media_dir(&state);
    fs::create_dir_all(&dir).map_err(e2s)?;
    let clean: String = name
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || " ._()-".contains(c) {
                c
            } else {
                ' '
            }
        })
        .collect();
    let file = format!("{}-{}", media_stamp(), clean.trim());
    lockfiles::write(&dir.join(&file), bytes)?;
    let stem = Path::new(&name)
        .file_stem()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default();
    Ok(Some(json!({ "file": file, "kind": kind, "name": stem })))
}
fn percent_decode(s: &str) -> String {
    let hex = |c: u8| (c as char).to_digit(16).map(|d| d as u8);
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let (Some(h), Some(l)) = (hex(b[i + 1]), hex(b[i + 2])) {
                out.push(h * 16 + l);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// A picture on the clipboard (a screenshot, say) saved as a PNG in the media folder
#[tauri::command]
async fn media_from_clipboard(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<Value>, String> {
    let Ok(img) = app.clipboard().read_image() else {
        return Ok(None);
    };
    let (w, h) = (img.width(), img.height());
    if w == 0 || h == 0 {
        return Ok(None);
    }
    let dir = media_dir(&state);
    fs::create_dir_all(&dir).map_err(e2s)?;
    let file = format!("{}-Pasted picture.png", media_stamp());
    let out = fs::File::create(dir.join(&file)).map_err(e2s)?;
    let mut enc = png::Encoder::new(std::io::BufWriter::new(out), w, h);
    enc.set_color(png::ColorType::Rgba);
    enc.set_depth(png::BitDepth::Eight);
    let mut writer = enc.write_header().map_err(e2s)?;
    writer.write_image_data(img.rgba()).map_err(e2s)?;
    writer.finish().map_err(e2s)?;
    Ok(Some(
        json!({ "file": file, "kind": "image", "name": "Pasted picture" }),
    ))
}

/// What's on the clipboard: its text (if any) and whether it holds a picture
#[tauri::command]
async fn clipboard_peek(app: AppHandle) -> Value {
    let text = app.clipboard().read_text().ok();
    let image = app
        .clipboard()
        .read_image()
        .map(|i| i.width() > 0)
        .unwrap_or(false);
    json!({ "text": text, "image": image })
}

/// A picture for a project page (docmedia.rs): its bytes are the request body. Returns its file name.
#[tauri::command]
async fn doc_media_save(
    state: State<'_, AppState>,
    request: tauri::ipc::Request<'_>,
) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("No picture arrived.".into());
    };
    if state.read_only.load(Ordering::Relaxed) {
        return Err("This data is open read-only, so the picture was not added.".into());
    }
    docmedia::save(&state.data_dir, media_stamp(), bytes)
}

/// Sets aside page pictures no page uses any more (called once at start-up). Does nothing while
/// the data is read-only: a file from a newer version may use pictures this one cannot see.
#[tauri::command]
async fn doc_media_tidy(state: State<'_, AppState>, keep: Vec<String>) -> Result<(), String> {
    if !state.read_only.load(Ordering::Relaxed) {
        docmedia::tidy(&state.data_dir, &keep, std::time::SystemTime::now());
    }
    Ok(())
}

/// Deletes media files that no note uses any more (called once at start-up)
#[tauri::command]
async fn media_prune(state: State<'_, AppState>, keep: Vec<String>) -> Result<u32, String> {
    // 3.1: a data file from a newer version may use files this version does not know about
    if state.read_only.load(Ordering::Relaxed) {
        return Ok(0);
    }
    let mut removed = 0;
    if let Ok(rd) = fs::read_dir(media_dir(&state)) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            // the page does not know the files of what is locked (boxes.rs)
            if !keep.contains(&name)
                && e.path().is_file()
                && lockfiles::box_of(&e.path()).is_none()
                && fs::remove_file(e.path()).is_ok()
            {
                removed += 1;
            }
        }
    }
    Ok(removed)
}

#[tauri::command]
async fn music_read(state: State<'_, AppState>, id: String) -> Result<Response, String> {
    Ok(Response::new(
        lockfiles::read(&music_file(&state, &id)?)?.to_vec(),
    ))
}

#[tauri::command(async)]
fn music_remove(state: State<'_, AppState>, id: String) -> Result<Vec<Track>, String> {
    let _ = fs::remove_file(music_file(&state, &id)?);
    Ok(list_music(&state))
}

// ---------------------------------------------------------------- the music player

#[tauri::command(async)]
fn music_play(state: State<'_, AppState>, id: String) {
    state.music.send(Cmd::Play(id));
}
#[tauri::command(async)]
fn music_play_tracks(state: State<'_, AppState>, ids: Vec<String>, index: usize) {
    state.music.send(Cmd::PlayTracks(ids, index));
}
#[tauri::command(async)]
fn music_set_tracks(state: State<'_, AppState>, ids: Vec<String>) {
    state.music.send(Cmd::SetTracks(ids));
}
#[tauri::command(async)]
fn music_next(state: State<'_, AppState>) {
    state.music.send(Cmd::Next);
}
#[tauri::command(async)]
fn music_prev(state: State<'_, AppState>) {
    state.music.send(Cmd::Prev);
}
#[tauri::command(async)]
fn music_toggle(state: State<'_, AppState>, fallback: Option<String>) {
    state.music.send(Cmd::Toggle(fallback));
}
#[tauri::command(async)]
fn music_stop(state: State<'_, AppState>) {
    state.music.send(Cmd::Stop);
}
#[tauri::command(async)]
fn music_volume(state: State<'_, AppState>, v: f32) {
    state.music.send(Cmd::Volume(v));
}
/// The sound outputs Settings can choose from (names as the system gives them).
#[tauri::command(async)]
fn music_outputs() -> Vec<String> {
    audio::output_names()
}
/// Music, stations and alarms play through this output ("" for the system's default).
#[tauri::command(async)]
fn music_output(state: State<'_, AppState>, name: String) {
    let name = name.trim().chars().take(200).collect::<String>();
    state
        .music
        .send(Cmd::Output((!name.is_empty()).then_some(name)));
}
#[tauri::command(async)]
fn music_state(state: State<'_, AppState>) -> Value {
    state.music.ask(Cmd::State)
}
#[tauri::command(async)]
fn music_debug(state: State<'_, AppState>) -> Value {
    state.music.ask(Cmd::Debug)
}
#[tauri::command(async)]
fn music_stations() -> Vec<Value> {
    synth::STATIONS
        .iter()
        .map(|(id, name, blurb)| json!({ "id": id, "name": name, "blurb": blurb }))
        .collect()
}

// ---------------------------------------------------------------- windows

// ---------------------------------------------------------------- weather (the one part that uses the internet)

const GEO_URL: &str = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL: &str = "https://api.open-meteo.com/v1/forecast";

fn weather_base(url: &'static str) -> String {
    #[cfg(feature = "e2e")]
    if let Ok(b) = std::env::var("CAL_TEST_WEATHER_BASE") {
        return format!(
            "{b}{}",
            if url == GEO_URL {
                "/search"
            } else {
                "/forecast"
            }
        );
    }
    url.to_string()
}

fn http_json(url: &str, query: &[(&str, String)]) -> Result<Value, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(12)))
        .user_agent(concat!("HeliumWorkspace/", env!("CARGO_PKG_VERSION")))
        .build()
        .into();
    let mut req = agent.get(url);
    for (k, v) in query {
        req = req.query(k, v);
    }
    match req.call() {
        Ok(mut resp) => resp
            .body_mut()
            .read_json::<Value>()
            .map_err(|e| format!("bad reply ({e})")),
        Err(ureq::Error::StatusCode(code)) => Err(format!("the weather service answered {code}")),
        Err(ureq::Error::Timeout(_)) => Err("offline".into()),
        Err(ureq::Error::Io(_))
        | Err(ureq::Error::HostNotFound)
        | Err(ureq::Error::ConnectionFailed) => Err("offline".into()),
        Err(e) => Err(e.to_string()),
    }
}

/// Places matching a name (for adding a place to the weather)
#[tauri::command]
async fn weather_search(name: String) -> Result<Value, String> {
    let name = name.trim().chars().take(80).collect::<String>();
    if name.len() < 2 {
        return Ok(json!([]));
    }
    tauri::async_runtime::spawn_blocking(move || {
        let v = http_json(
            &weather_base(GEO_URL),
            &[
                ("name", name),
                ("count", "8".into()),
                ("language", "en".into()),
                ("format", "json".into()),
            ],
        )?;
        Ok(v.get("results").cloned().unwrap_or(json!([])))
    })
    .await
    .map_err(e2s)?
}

/// The names of the values asked for: (current, hourly, daily, days ahead). The first set is what
/// the card can show; the second, what it cannot do without, is asked for if the first is refused.
const FORECAST_ASKS: [(&str, &str, &str, &str); 2] = [
    (
        "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day,precipitation,pressure_msl,dew_point_2m,visibility",
        "temperature_2m,weather_code,precipitation_probability,is_day",
        "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max,sunrise,sunset",
        "10",
    ),
    (
        "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,is_day,precipitation",
        "temperature_2m,weather_code,precipitation_probability,is_day",
        "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset",
        "7",
    ),
];

/// Current weather, the coming hours and the next ten days for one place
#[tauri::command]
async fn weather_forecast(lat: f64, lon: f64) -> Result<Value, String> {
    if !(-90.0..=90.0).contains(&lat) || !(-180.0..=180.0).contains(&lon) {
        return Err("bad place".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let ask = |(current, hourly, daily, days): (&str, &str, &str, &str)| {
            http_json(
                &weather_base(FORECAST_URL),
                &[
                    ("latitude", format!("{lat:.4}")),
                    ("longitude", format!("{lon:.4}")),
                    ("current", current.into()),
                    ("hourly", hourly.into()),
                    ("daily", daily.into()),
                    ("timezone", "auto".into()),
                    ("forecast_days", days.into()),
                    ("wind_speed_unit", "kmh".into()),
                ],
            )
        };
        match ask(FORECAST_ASKS[0]) {
            // 400: the service does not know one of the names
            Err(e) if e.ends_with(" 400") => ask(FORECAST_ASKS[1]),
            other => other,
        }
    })
    .await
    .map_err(e2s)?
}

/// The main window, looked up by name.
///
/// These three commands must NOT take a `tauri::WebviewWindow` argument (3.0.1 test 5). Tauri
/// resolves that from the webview that called, and only when that webview is its window's one and
/// only webview. As soon as a site tab exists — Watch, Lab › Online or Library › Browser, each a
/// child webview in this same window (watch.rs) — the main page stops being a "WebviewWindow" and
/// every such command fails with "current webview is not a WebviewWindow". That is exactly what
/// broke F11: it worked until the first site tab of the session and silently did nothing after.
///
/// Looking the window up by name instead does not depend on who called, and it also means a site
/// tab can never put the app full screen by calling in: these commands always act on `main`.
///
/// It has to be `get_window`, not `get_webview_window`: the latter answers None for exactly the
/// same reason, once the window holds more than one webview. What is wanted here is the operating
/// system window, which is what full screen is a property of.
fn main_window(app: &AppHandle) -> Result<tauri::Window, String> {
    app.get_window("main")
        .ok_or_else(|| "the main window is not open".to_string())
}

/// The main page itself, for the few things that are the webview's rather than the window's
/// (running a script in it). `get_webview` is the one that keeps working when the window holds
/// several webviews; `get_webview_window` is not (see `main_window`).
fn main_webview(app: &AppHandle) -> Option<tauri::Webview> {
    app.get_webview("main")
}

/// F11: full screen on or off for the main window. Returns whether it is now full screen.
#[tauri::command]
fn toggle_fullscreen(app: AppHandle) -> Result<bool, String> {
    let window = main_window(&app)?;
    let now = !window.is_fullscreen().map_err(e2s)?;
    window.set_fullscreen(now).map_err(e2s)?;
    window.is_fullscreen().map_err(e2s)
}

/// Full screen set to exactly `on`, rather than flipped (3.0.1 test 5). Returns the state the
/// window is actually in afterwards, read back from the window rather than assumed: Stage mode
/// needs to know, and a window manager is free to refuse.
///
/// Setting it to what it already is does nothing, so this is safe to call on every Stage change.
#[tauri::command]
fn set_fullscreen(app: AppHandle, on: bool) -> Result<bool, String> {
    let window = main_window(&app)?;
    if window.is_fullscreen().map_err(e2s)? != on {
        window.set_fullscreen(on).map_err(e2s)?;
    }
    window.is_fullscreen().map_err(e2s)
}

/// Whether the main window is full screen. The page asks on startup, because the window can be
/// full screen before the page has drawn anything (it is remembered across restarts by the OS on
/// macOS, and can be set from the command line).
#[tauri::command]
fn is_fullscreen(app: AppHandle) -> Result<bool, String> {
    main_window(&app)?.is_fullscreen().map_err(e2s)
}

/// Opens a web page or the Spotify app (only these kinds of links)
#[tauri::command(async)]
fn open_external(app: AppHandle, url: String) -> Result<(), String> {
    // http: links of a portfolio or a page (3.6); mailto: opens the mail program, without the
    // extra fields (?subject=, ?attach=) an address in a link could carry
    let mail = url.strip_prefix("mailto:").is_some_and(|m| {
        m.contains('@')
            && m.len() < 255
            && m.chars()
                .all(|c| c.is_ascii_alphanumeric() || "@._+-".contains(c))
    });
    let ok = url.starts_with("https://")
        || url.starts_with("http://")
        || url.starts_with("spotify:")
        || mail;
    if !ok {
        return Err("not allowed".into());
    }
    let_browser_come_forward();
    app.opener().open_url(url, None::<&str>).map_err(e2s)
}

/// Windows only lets the program in front hand the front to another one. Without this the
/// browser opens the new tab behind Helium Workspace, and the user sees nothing happen.
fn let_browser_come_forward() {
    #[cfg(target_os = "windows")]
    // SAFETY: a plain Win32 call with a constant argument; it touches no memory of ours.
    unsafe {
        use windows_sys::Win32::UI::WindowsAndMessaging::{AllowSetForegroundWindow, ASFW_ANY};
        AllowSetForegroundWindow(ASFW_ANY);
    }
}

// ---------------------------------------------------------------- library

#[tauri::command(async)]
fn library_folder(state: State<'_, AppState>) -> String {
    library::dir(&state.data_dir).to_string_lossy().to_string()
}
#[tauri::command]
async fn library_import(app: AppHandle, state: State<'_, AppState>) -> Result<Value, String> {
    let picked = pick_files(&app, "Add to your library", "Any file", &[]);
    library::import(&state.data_dir, picked)
}
/// 3.0.1 test 4: a big dropped file, saved in parts (library.rs); begin gives a token
#[tauri::command]
async fn library_upload_begin(state: State<'_, AppState>, name: String) -> Result<String, String> {
    library::upload_begin(&state.data_dir, &name)
}
/// One part of a file being saved: bytes in the body, the token in the "x-token" header
#[tauri::command]
async fn library_upload_part(request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("no data".into());
    };
    let token = request
        .headers()
        .get("x-token")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();
    library::upload_part(&token, bytes)
}
#[tauri::command]
async fn library_upload_end(state: State<'_, AppState>, token: String) -> Result<Value, String> {
    let data = state.data_dir.clone();
    off_the_pool(move || library::upload_end(&data, &token)).await
}
#[tauri::command]
fn library_upload_abort(token: String) {
    library::upload_abort(&token);
}
/// Shows a Library file selected in its folder (3.0.1 test 4)
#[tauri::command]
fn library_reveal(app: AppHandle, state: State<'_, AppState>, file: String) -> Result<(), String> {
    let p = library::file_path(&state.data_dir, &file)?;
    #[cfg(feature = "e2e")]
    if std::env::var_os("CAL_TEST_NO_OPEN").is_some() {
        return if p.exists() {
            Ok(())
        } else {
            Err("not there".into())
        };
    }
    app.opener().reveal_item_in_dir(p).map_err(e2s)
}
/// 3.0.1 test 4: files dropped on a site page (Watch, Lab › Online, Library › Browser, the
/// reader) go into the Library. Those pages are other people's code with no bridge to Helium, so
/// Rust takes the drop (Tauri's own drag-and-drop handler is on in their webviews) and tells the
/// app page what was added. A drop on the app page itself is handled by the page.
fn site_drop(app: &AppHandle, label: &str, paths: Vec<PathBuf>) {
    let site = label.starts_with("watch-");
    if !site || paths.is_empty() {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        let state = app.state::<AppState>();
        let got = library::import(&state.data_dir, paths)
            .unwrap_or_else(|e| json!({ "items": [], "skipped": 0, "error": e }));
        let _ = app.emit_to("main", "library-dropped", got);
    });
}
#[cfg(feature = "e2e")]
#[tauri::command]
fn test_site_drop(app: AppHandle, label: String, paths: Vec<String>) {
    site_drop(&app, &label, paths.into_iter().map(PathBuf::from).collect());
}
/// A file dropped onto the library: bytes in the body, name in the "x-name" header
#[tauri::command]
async fn library_save(
    state: State<'_, AppState>,
    request: tauri::ipc::Request<'_>,
) -> Result<Value, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("no file".into());
    };
    let name = percent_decode(
        request
            .headers()
            .get("x-name")
            .and_then(|v| v.to_str().ok())
            .unwrap_or("file"),
    );
    library::save_bytes(&state.data_dir, &name, bytes)
}
/// Office: the hash (64 characters) and the bytes of a document or a deck of the Library
#[tauri::command]
async fn office_read(
    state: State<'_, AppState>,
    file: String,
    original: bool,
) -> Result<tauri::ipc::Response, String> {
    office::read(&state.data_dir, &file, original).map(tauri::ipc::Response::new)
}
/// Office: saves one. Bytes in the body; "x-file", "x-base" (the hash it came from) and "x-keep" in the headers
#[tauri::command]
async fn office_write(
    state: State<'_, AppState>,
    request: tauri::ipc::Request<'_>,
) -> Result<Value, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("no file".into());
    };
    let head = |k: &str| {
        request
            .headers()
            .get(k)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .to_string()
    };
    office::write(
        &state.data_dir,
        &percent_decode(&head("x-file")),
        &head("x-base"),
        head("x-keep") == "1",
        bytes,
    )
}
#[tauri::command]
async fn office_look(state: State<'_, AppState>, file: String) -> Result<Value, String> {
    office::look(&state.data_dir, &file)
}
#[tauri::command]
async fn office_fonts_missing(names: Vec<String>) -> Vec<String> {
    office::fonts_missing(&names)
}
#[tauri::command]
async fn office_font(family: String, bold: bool, italic: bool) -> tauri::ipc::Response {
    tauri::ipc::Response::new(office::font(&family, bold, italic))
}
/// Office: the files given with "Open with", now copied into the Library
#[tauri::command]
async fn office_arrivals(state: State<'_, AppState>) -> Result<Value, String> {
    office::arrivals(&state.data_dir)
}
/// Office: how many screens there are
#[tauri::command]
fn office_screens(app: AppHandle) -> usize {
    app.available_monitors().map(|m| m.len()).unwrap_or(1)
}
/// Office: the slides on another screen than Helium's, full screen; with one screen, in a window.
/// The window has no capability at all (capabilities/), so its page can call nothing in Rust. `at` is
/// the part after "#" that names the talk.
#[tauri::command]
async fn office_show(app: AppHandle, at: String) -> Result<(), String> {
    let known = at.strip_prefix("pptx-audience&nonce=").is_some_and(|n| {
        (8..=64).contains(&n.len()) && n.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
    });
    if !known {
        return Err("not a talk".into());
    }
    if let Some(old) = app.get_webview_window(OFFICE_SHOW) {
        let _ = old.destroy();
    }
    let here = app
        .get_webview_window("main")
        .and_then(|w| w.current_monitor().ok().flatten())
        .map(|m| *m.position());
    let other = app
        .available_monitors()
        .unwrap_or_default()
        .into_iter()
        .find(|m| Some(*m.position()) != here);
    let page = WebviewUrl::App(format!("office-show.html#{at}").into());
    #[allow(unused_mut)]
    let mut b = WebviewWindowBuilder::new(&app, OFFICE_SHOW, page)
        .title("Slides - Helium Workspace")
        .inner_size(1280.0, 720.0)
        .background_color(tauri::window::Color(0, 0, 0, 255))
        .focused(false)
        .on_navigation(local_only);
    #[cfg(target_os = "windows")]
    {
        b = b.additional_browser_args(WV2_ARGS);
    }
    if let Some(m) = &other {
        let at: tauri::LogicalPosition<f64> = m.position().to_logical(m.scale_factor());
        b = b.position(at.x, at.y).decorations(false);
    }
    let win = b.build().map_err(|e| e.to_string())?;
    if other.is_some() {
        let _ = win.set_fullscreen(true);
    }
    win.on_window_event(move |e| {
        if matches!(e, tauri::WindowEvent::Destroyed) {
            let _ = app.emit_to("main", "office-show-closed", ());
        }
    });
    Ok(())
}
const OFFICE_SHOW: &str = "office-show";
#[tauri::command]
fn office_show_end(app: AppHandle) {
    if let Some(w) = app.get_webview_window(OFFICE_SHOW) {
        let _ = w.destroy();
    }
}
/// Adds the files that ship with the app (once each)
#[tauri::command]
async fn library_starter(app: AppHandle, state: State<'_, AppState>) -> Result<Value, String> {
    let mut folders = Vec::new();
    #[cfg(feature = "e2e")]
    if let Some(d) = std::env::var_os("CAL_TEST_STARTER") {
        folders.push(PathBuf::from(d));
    }
    if let Ok(r) = app.path().resource_dir() {
        folders.push(r.join("starter-library"));
    }
    if let Some(d) = std::env::current_exe()
        .ok()
        .and_then(|e| e.parent().map(|p| p.join("starter-library")))
    {
        folders.push(d);
    }
    folders.retain(|f| f.is_dir());
    Ok(library::starter(&state.data_dir, &folders))
}
/// A password-protected copy of a Library PDF (pdfpass.rs), added to the Library beside it.
/// Returns the new file's description, as library_save does.
#[tauri::command]
async fn library_pdf_protect(
    state: State<'_, AppState>,
    file: String,
    title: String,
    password: String,
) -> Result<Value, String> {
    let data = state.data_dir.clone();
    off_the_pool(move || {
        let src = library::file_path(&data, &file)?;
        let len = lockfiles::plain_len(&src)
            .map_err(|_| "That PDF is not there any more.".to_string())?;
        if len as usize > pdfpass::MAX_BYTES {
            return Err("That PDF is over 200 MB, too large to protect here.".into());
        }
        let bytes = lockfiles::read(&src)?;
        let locked = pdfpass::protect(&bytes, &password)?;
        let stem: String = title
            .chars()
            .filter(|c| !c.is_control())
            .take(80)
            .collect::<String>()
            .trim()
            .trim_end_matches(".pdf")
            .to_string();
        let name = format!(
            "{} (with password).pdf",
            if stem.is_empty() { "Document" } else { &stem }
        );
        library::save_bytes(&data, &name, &locked)
    })
    .await
}

#[tauri::command(async)]
fn library_remove(state: State<'_, AppState>, file: String) -> Result<(), String> {
    library::remove(&state.data_dir, &file)
}
#[tauri::command]
async fn library_text(state: State<'_, AppState>, file: String) -> Result<Value, String> {
    library::text(&state.data_dir, &file)
}
#[tauri::command]
async fn library_epub(state: State<'_, AppState>, file: String) -> Result<Value, String> {
    let p = library::file_path(&state.data_dir, &file)?;
    let ch = library::epub_chapters(&p)?;
    Ok(Value::Array(
        ch.into_iter()
            .map(|(title, html)| json!({ "title": title, "html": html }))
            .collect(),
    ))
}
#[tauri::command]
async fn library_search(state: State<'_, AppState>, query: String) -> Result<Value, String> {
    Ok(library::search(&state.data_dir, &query))
}
/// Opens a library file in the computer's own program for it
#[tauri::command(async)]
fn library_open(app: AppHandle, state: State<'_, AppState>, file: String) -> Result<(), String> {
    let p = library::file_path(&state.data_dir, &file)?;
    // sealed under the workspace lock: a private copy (cleared when Helium starts and quits, as the
    // vault's are) is what the other program opens; changes made there do not come back
    let p = if lockfiles::is_sealed(&p) {
        lockfiles::plain_copy(&p)?
    } else {
        p
    };
    app.opener()
        .open_path(p.to_string_lossy(), None::<&str>)
        .map_err(e2s)
}

// ---------------------------------------------------------------- the computer's switches (system.rs)

/// Wi-Fi, Bluetooth, sound, brightness and the rest, as they are now; null where not possible
#[tauri::command]
async fn system_status(app: AppHandle) -> Result<Value, String> {
    off_the_pool(move || Ok(app.state::<AppState>().system.status())).await
}
/// Programs making sound, for the mixer
#[tauri::command]
async fn system_apps(app: AppHandle) -> Result<Value, String> {
    off_the_pool(move || Ok(app.state::<AppState>().system.apps())).await
}
/// Changes one of them
#[tauri::command]
async fn system_set(app: AppHandle, what: String, value: Value) -> Result<(), String> {
    off_the_pool(move || app.state::<AppState>().system.set(&what, &value)).await
}

// ---------------------------------------------------------------- vault (vault.rs)
// Every call runs on a blocking thread: making a key takes about half a second and adding a big
// file takes as long as reading it. Passwords arrive as plain strings over IPC and are moved into
// wiped buffers straight away.

/// Runs `work` with the vault on a blocking thread
async fn with_vault<T: Send + 'static>(
    app: AppHandle,
    work: impl FnOnce(&vault::Vault, &Path) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    off_the_pool(move || {
        let state = app.state::<AppState>();
        work(&state.vault, &state.data_dir)
    })
    .await
}
/// Documents › Helium Vault, until the user chooses another folder
fn vault_default_place(app: &AppHandle) -> PathBuf {
    #[cfg(feature = "e2e")]
    if let Some(d) = std::env::var_os("CAL_TEST_VAULT_DIR") {
        return PathBuf::from(d);
    }
    app.path()
        .document_dir()
        .or_else(|_| app.path().home_dir())
        .unwrap_or_default()
        .join(vaultdir::FOLDER_NAME)
}
/// Files Explorer or Finder asked Helium to open. Only `.hwvault`, `.hwlock` and Office files are kept; the
/// page is told that some came and asks what they are, by name.
fn files_opened(app: &AppHandle, files: impl Iterator<Item = PathBuf>) {
    let files: Vec<PathBuf> = files.collect();
    // Word and PowerPoint files (3.7.3) wait for the page too, which copies them into the Library
    if office::arrive(files.iter().cloned()) {
        let _ = app.emit_to("main", "office-arrived", ());
    }
    if let Some(state) = app.try_state::<AppState>() {
        if state.vault.arrive(files) {
            let _ = app.emit_to("main", "vault-arrived", ());
        }
    }
}
#[tauri::command]
async fn vault_status(app: AppHandle) -> Result<Value, String> {
    with_vault(app, |v, d| v.status(d)).await
}
/// Makes the vault; returns the recovery key, which the page shows once
#[tauri::command]
async fn vault_create(app: AppHandle, password: String) -> Result<String, String> {
    let password = Zeroizing::new(password);
    with_vault(app, move |v, d| {
        v.create(d, password).map(|r| r.to_string())
    })
    .await
}
#[tauri::command]
async fn vault_unlock(app: AppHandle, password: String) -> Result<Value, String> {
    let password = Zeroizing::new(password);
    with_vault(app, move |v, d| v.unlock(d, password)).await
}
#[tauri::command]
async fn vault_recover(app: AppHandle, code: String, password: String) -> Result<Value, String> {
    let (code, password) = (Zeroizing::new(code), Zeroizing::new(password));
    with_vault(app, move |v, d| v.recover(d, code, password)).await
}
#[tauri::command]
async fn vault_lock(app: AppHandle) -> Result<Vec<String>, String> {
    with_vault(app, |v, _| Ok(v.lock())).await
}
#[tauri::command]
async fn vault_change_password(
    app: AppHandle,
    old: String,
    password: String,
) -> Result<(), String> {
    let (old, password) = (Zeroizing::new(old), Zeroizing::new(password));
    with_vault(app, move |v, d| v.change_password(d, old, password)).await
}
#[tauri::command(async)]
fn vault_set_idle(state: State<'_, AppState>, minutes: u64) {
    state.vault.set_idle(minutes);
}
/// Picks files and encrypts them into the vault. The originals stay until the page has asked the
/// user and calls `vault_delete_originals`
#[tauri::command]
async fn vault_add(app: AppHandle) -> Result<Value, String> {
    let picked = pick_files(&app, "Add files to the vault", "Files to encrypt", &[]);
    if picked.is_empty() {
        return Ok(Value::Null);
    }
    with_vault(app, move |v, d| v.add(&picked, &vaultdir::Roots::here(d))).await
}
/// Encrypts a Library file into the vault under `name`; the page removes the Library item only
/// after this has succeeded (the add checks the sealed copy opens first)
#[tauri::command]
async fn vault_add_library(app: AppHandle, file: String, name: String) -> Result<Value, String> {
    with_vault(app, move |v, d| {
        let p = library::file_path(d, &file)?;
        if lockfiles::is_sealed(&p) {
            // the vault seals from a plain file: a private copy, gone as soon as it is added
            let tmp = lockfiles::plain_copy(&p)?;
            let r = v.add_as(&[(tmp.clone(), name)]);
            let _ = fs::remove_file(&tmp);
            return r;
        }
        v.add_as(&[(p, name)])
    })
    .await
}
/// The decrypted bytes of a vault file, for showing in the app (at most 300 MB); nothing is
/// written to disk
#[tauri::command]
async fn vault_read(app: AppHandle, id: String) -> Result<Response, String> {
    let mut bytes = with_vault(app, move |v, _| v.read(&id)).await?;
    Ok(Response::new(std::mem::take(&mut *bytes)))
}
/// Saves a decrypted copy where the user chooses; the path, or null when cancelled
#[tauri::command]
async fn vault_export(app: AppHandle, id: String, name: String) -> Result<Option<String>, String> {
    #[cfg(feature = "e2e")]
    let dest = std::env::var_os("CAL_TEST_SAVE_DIR").map(|d| PathBuf::from(d).join(&name));
    #[cfg(not(feature = "e2e"))]
    let dest: Option<PathBuf> = None;
    let dest = match dest {
        Some(d) => Some(d),
        None => app
            .dialog()
            .file()
            .set_title("Save a copy (not encrypted)")
            .set_file_name(&name)
            .blocking_save_file()
            .and_then(|f| f.into_path().ok()),
    };
    let Some(dest) = dest else { return Ok(None) };
    let shown = dest.to_string_lossy().to_string();
    with_vault(app, move |v, _| v.export(&id, &dest)).await?;
    Ok(Some(shown))
}
/// Decrypts into the private temporary folder and opens the copy in its usual program
#[tauri::command]
async fn vault_open(app: AppHandle, id: String) -> Result<(), String> {
    let opener = app.clone();
    let p = with_vault(app, move |v, _| v.open_copy(&id)).await?;
    #[cfg(feature = "e2e")]
    if std::env::var_os("CAL_TEST_NO_OPEN").is_some() {
        return Ok(());
    }
    opener
        .opener()
        .open_path(p.to_string_lossy(), None::<&str>)
        .map_err(e2s)
}
#[tauri::command]
async fn vault_rename(app: AppHandle, id: String, name: String) -> Result<Value, String> {
    with_vault(app, move |v, _| v.rename(&id, &name)).await
}
#[tauri::command]
async fn vault_delete(app: AppHandle, id: String) -> Result<Value, String> {
    with_vault(app, move |v, _| v.delete(&id)).await
}
/// Deletes the originals the user ticked (numbers from the last `vault_add` or `vault_lock_file`)
#[tauri::command]
async fn vault_delete_originals(app: AppHandle, which: Vec<usize>) -> Result<Value, String> {
    with_vault(app, move |v, _| Ok(v.delete_originals(&which))).await
}
/// Makes a text file or a document inside the vault: `{ id, files }`
#[tauri::command]
async fn vault_new(app: AppHandle, name: String, text: String) -> Result<Value, String> {
    let text = Zeroizing::new(text);
    with_vault(app, move |v, _| v.new_file(&name, text.as_bytes())).await
}
/// Saves what the vault's editor holds, encrypted: `{ size, modified }`
#[tauri::command]
async fn vault_save(app: AppHandle, id: String, text: String) -> Result<Value, String> {
    let text = Zeroizing::new(text);
    with_vault(app, move |v, _| v.save(&id, text.as_bytes())).await
}
/// Chooses where a new vault's folder goes, or where an older vault moves to; the status after,
/// or null when cancelled
#[tauri::command]
async fn vault_choose_place(app: AppHandle) -> Result<Value, String> {
    let title = "Where should the vault folder be?";
    let Some(d) = pick_folder_for(&app, title, "CAL_TEST_PICK_VAULTDIR") else {
        return Ok(Value::Null);
    };
    with_vault(app, move |v, data| {
        v.set_place(vaultdir::folder_for(&d));
        v.status(data)
    })
    .await
}
/// Moves the vault folder (or, when it is not there, says where it is now); the list, or null
#[tauri::command]
async fn vault_move(app: AppHandle) -> Result<Value, String> {
    let title = "Where should the vault folder be?";
    let Some(d) = pick_folder_for(&app, title, "CAL_TEST_PICK_VAULTDIR") else {
        return Ok(Value::Null);
    };
    with_vault(app, move |v, data| v.move_to(data, &d)).await
}
#[tauri::command]
async fn vault_hide_names(app: AppHandle, hide: bool) -> Result<Value, String> {
    with_vault(app, move |v, d| v.hide_names(d, hide)).await
}
#[tauri::command]
async fn vault_delete_kept(app: AppHandle) -> Result<(), String> {
    with_vault(app, |v, d| v.delete_kept(d)).await
}
/// Opens the vault folder in Explorer or Finder, with file `id` selected when there is one
#[tauri::command]
async fn vault_show(app: AppHandle, id: Option<String>) -> Result<(), String> {
    let opener = app.clone();
    let one = id.is_some();
    let p = with_vault(app, move |v, _| v.place_of(id.as_deref())).await?;
    #[cfg(feature = "e2e")]
    if std::env::var_os("CAL_TEST_NO_OPEN").is_some() {
        return Ok(());
    }
    if one {
        return opener.opener().reveal_item_in_dir(p).map_err(e2s);
    }
    opener
        .opener()
        .open_path(p.to_string_lossy(), None::<&str>)
        .map_err(e2s)
}
/// The vault and locked files that were double-clicked: `{ vault: [names], locks: [names] }`
#[tauri::command]
async fn vault_arrivals(app: AppHandle) -> Result<Value, String> {
    with_vault(app, |v, d| Ok(v.arrivals(d))).await
}
/// Those files as list entries, once the vault is open: `{ files, failed }`
#[tauri::command]
async fn vault_visit(app: AppHandle) -> Result<Value, String> {
    with_vault(app, |v, _| v.visit()).await
}
/// Picks files for Lock a file (`kind` "lock") or Unlock a file ("unlock"); returns their names.
/// The paths stay here; the page refers to them by number.
#[tauri::command]
async fn vault_pick(app: AppHandle, kind: String) -> Result<Vec<String>, String> {
    let picked = if kind == "unlock" {
        pick_files(&app, "Unlock a file", "Locked files", &[vault::LOCK_EXT])
    } else {
        pick_files(&app, "Lock a file", "Files to encrypt", &[])
    };
    with_vault(app, move |v, _| Ok(v.set_picked(picked))).await
}
/// Locks picked file `i` into `<name>.hwlock` beside it: `{ name, folder, shown, originals }`,
/// where `shown` is the number to pass to `vault_show_folder`, and `originals` is as in `vault_add`
#[tauri::command]
async fn vault_lock_file(app: AppHandle, i: usize, password: String) -> Result<Value, String> {
    let password = Zeroizing::new(password);
    with_vault(app, move |v, d| {
        let src = v.picked(i)?;
        let was = vault::seen(&src);
        let out = vault::lock_file(&src, password)?;
        let mut r = written(v, out);
        r["originals"] = v.locked_original(&src, was, &vaultdir::Roots::here(d));
        Ok(r)
    })
    .await
}
/// Unlocks picked `.hwlock` file `i` beside it: `{ name, folder, shown }`
#[tauri::command]
async fn vault_unlock_file(app: AppHandle, i: usize, password: String) -> Result<Value, String> {
    let password = Zeroizing::new(password);
    with_vault(app, move |v, _| {
        let out = vault::unlock_file(&v.picked(i)?, password)?;
        Ok(written(v, out))
    })
    .await
}
fn written(v: &vault::Vault, out: PathBuf) -> Value {
    let name = out
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default();
    let folder = out
        .parent()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    json!({ "name": name, "folder": folder, "shown": v.remember(out) })
}
/// Shows a file Lock / Unlock a file wrote (or one picked), selected in its folder
#[tauri::command]
async fn vault_show_folder(app: AppHandle, i: usize) -> Result<(), String> {
    let opener = app.clone();
    let p = with_vault(app, move |v, _| v.picked(i)).await?;
    #[cfg(feature = "e2e")]
    if std::env::var_os("CAL_TEST_NO_OPEN").is_some() {
        return Ok(());
    }
    opener.opener().reveal_item_in_dir(p).map_err(e2s)
}

// ---------------------------------------------------------------- speech-to-text (stt.rs)

/// Folders a model may be shipped in: the app's resources and a `speech` folder beside the exe
fn stt_shipped(app: &AppHandle) -> Vec<PathBuf> {
    let mut v = Vec::new();
    if let Ok(r) = app.path().resource_dir() {
        v.push(r.join("speech"));
    }
    if let Some(d) = std::env::current_exe()
        .ok()
        .and_then(|e| e.parent().map(|p| p.join("speech")))
    {
        v.push(d);
    }
    v
}
#[tauri::command(async)]
fn stt_status(app: AppHandle, state: State<'_, AppState>) -> Value {
    state.stt.status(&state.data_dir, &stt_shipped(&app))
}
/// Words from 16 kHz mono samples (little-endian f32 in the body). Nothing leaves the computer.
#[tauri::command]
async fn stt_transcribe(
    app: AppHandle,
    request: tauri::ipc::Request<'_>,
) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("no sound".into());
    };
    let samples = stt::samples_from_bytes(bytes)?;
    off_the_pool(move || {
        let state = app.state::<AppState>();
        let (model, _) = stt::find_model(&state.data_dir, &stt_shipped(&app))
            .ok_or("There is no speech model yet. Get it in Settings › Speech to text.")?;
        state.stt.transcribe(&model, &samples)
    })
    .await
}
#[tauri::command(async)]
fn stt_cancel(state: State<'_, AppState>) {
    state.stt.cancel();
}
/// Downloads the English model once (needs internet), with `stt-progress` events `{ got, total }`
#[tauri::command]
async fn stt_download(app: AppHandle) -> Result<(), String> {
    off_the_pool(move || {
        let state = app.state::<AppState>();
        let tell = app.clone();
        state.stt.download(&state.data_dir, move |got, total| {
            let _ = tell.emit("stt-progress", json!({ "got": got, "total": total }));
        })
    })
    .await
}
/// Uses a model file the user has; the file's name, or null when nothing was picked
#[tauri::command]
async fn stt_import(app: AppHandle) -> Result<Option<String>, String> {
    let picked = pick_files(
        &app,
        "A whisper.cpp speech model",
        "Speech models",
        &["bin"],
    );
    let Some(p) = picked.into_iter().next() else {
        return Ok(None);
    };
    off_the_pool(move || {
        let state = app.state::<AppState>();
        stt::import(&state.data_dir, &p).map(Some)
    })
    .await
}
#[tauri::command(async)]
fn stt_remove(state: State<'_, AppState>) {
    stt::remove(&state.data_dir);
}

// ---------------------------------------------------------------- alarms

/// An alarm is going off: bring the window up over everything, notify, and start the chime
#[tauri::command(async)]
fn alarm_ring(app: AppHandle, state: State<'_, AppState>, title: String, body: String) {
    state.music.send(Cmd::Alarm(true));
    if let Some(w) = app.get_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        // Windows doesn't let an app take the foreground on its own: briefly sitting on top does it
        let _ = w.set_always_on_top(true);
        let _ = w.set_focus();
        let _ = w.request_user_attention(Some(tauri::UserAttentionType::Critical));
        let w2 = w.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(1500));
            let _ = w2.set_always_on_top(false);
        });
    }
    // an alarm always rings; while Private is on its notification says only "Notification"
    let (title, body) = if state.privacy.is_on() {
        (
            privacy::GENERIC_TITLE.to_string(),
            privacy::GENERIC_BODY.to_string(),
        )
    } else {
        (title, body)
    };
    let _ = show_notification(&app, title, body);
}

/// Snoozed or dismissed: stop the chime
#[tauri::command(async)]
fn alarm_stop(app: AppHandle, state: State<'_, AppState>) {
    state.music.send(Cmd::Alarm(false));
    if let Some(w) = app.get_window("main") {
        let _ = w.request_user_attention(None);
    }
}

/// The page has drawn itself: swap the splash for the main window (never sooner than SPLASH_MIN)
#[tauri::command(async)]
fn app_ready(app: AppHandle, state: State<'_, AppState>) {
    reveal(&app, &state);
}

fn reveal(app: &AppHandle, state: &AppState) {
    if state.ready.swap(true, Ordering::SeqCst) {
        return;
    }
    let wait = SPLASH_MIN.saturating_sub(state.started.elapsed());
    let hidden = state.hidden_start;
    let app = app.clone();
    std::thread::spawn(move || {
        if app.get_webview_window("splash").is_some() {
            std::thread::sleep(wait);
        }
        if !hidden {
            if let Some(w) = app.get_window("main") {
                let _ = w.show();
                let _ = w.set_focus();
            }
        }
        if let Some(s) = app.get_webview_window("splash") {
            let _ = s.close();
        }
        #[cfg(feature = "e2e")]
        if let Ok(path) = std::env::var("CAL_TEST_JS") {
            std::thread::sleep(Duration::from_millis(600));
            if let (Ok(js), Some(w)) = (fs::read_to_string(path), main_webview(&app)) {
                let _ = w.eval(&js);
            }
        }
    });
}

fn show_main(app: &AppHandle) {
    let state = app.state::<AppState>();
    if !state.ready.load(Ordering::SeqCst) {
        return; // still starting: it appears by itself in a moment
    }
    if let Some(w) = app.get_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Opens the system's own screen-capture tool: the Windows Snipping Tool (through its
/// `ms-screenclip:` address, handed to Explorer by full path) or the macOS Screenshot app.
/// The two addresses are fixed; nothing from the page reaches the command line.
#[tauri::command(async)]
fn open_snipping_tool(video: bool) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let spawned = {
        let root = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
        let address = if video {
            "ms-screenclip://capture/video?enabledModes=RecordAllModes"
        } else {
            "ms-screenclip://capture/image?rectangle"
        };
        std::process::Command::new(PathBuf::from(root).join("explorer.exe"))
            .arg(address)
            .spawn()
    };
    #[cfg(target_os = "macos")]
    let spawned = {
        let _ = video; // the Screenshot app offers both pictures and recordings itself
        std::process::Command::new("/usr/bin/open")
            .args(["-a", "Screenshot"])
            .spawn()
    };
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let spawned: std::io::Result<std::process::Child> = {
        let _ = video;
        Err(std::io::Error::new(
            std::io::ErrorKind::Unsupported,
            "the screen-capture button is only set up for Windows and macOS",
        ))
    };
    match spawned {
        Ok(mut child) => {
            std::thread::spawn(move || {
                let _ = child.wait();
            });
            Ok(())
        }
        Err(e) => Err(format!("Could not open the capture tool: {e}")),
    }
}

/// The one global hotkey the app registers: Ctrl + Alt + H, for quick capture.
fn capture_shortcut() -> tauri_plugin_global_shortcut::Shortcut {
    use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut};
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyH)
}

/// Brings the window up with the quick-capture box open. The page is told how the window was
/// before (`hide`, `minimize` or nothing), so it can put it back once the note is saved.
fn quick_capture(app: &AppHandle) {
    if !app.state::<AppState>().ready.load(Ordering::SeqCst) {
        return;
    }
    let Some(w) = app.get_window("main") else {
        return;
    };
    let restore = if !w.is_visible().unwrap_or(true) {
        "hide"
    } else if w.is_minimized().unwrap_or(false) {
        "minimize"
    } else {
        ""
    };
    show_main(app);
    if let Err(e) = w.emit("quick-capture", restore) {
        eprintln!("quick capture could not reach the window: {e}");
    }
}

/// Turns the quick-capture hotkey on or off. Fails with a plain message when another program
/// already holds the combination.
#[tauri::command]
fn quick_capture_set(app: AppHandle, on: bool) -> Result<bool, String> {
    use tauri_plugin_global_shortcut::GlobalShortcutExt;
    let keys = app.global_shortcut();
    let shortcut = capture_shortcut();
    if on && !keys.is_registered(shortcut) {
        keys.register(shortcut).map_err(|e| {
            eprintln!("could not register the quick-capture hotkey: {e}");
            "Another program is already using Ctrl + Alt + H.".to_string()
        })?;
    } else if !on && keys.is_registered(shortcut) {
        keys.unregister(shortcut).map_err(|e| {
            eprintln!("could not release the quick-capture hotkey: {e}");
            "The hotkey could not be turned off.".to_string()
        })?;
    }
    Ok(on)
}

/// Puts the window back the way it was before quick capture brought it up.
#[tauri::command]
fn quick_capture_done(app: AppHandle, restore: String) {
    if let Some(w) = app.get_window("main") {
        match restore.as_str() {
            "hide" => drop(w.hide()),
            "minimize" => drop(w.minimize()),
            _ => {}
        }
    }
}

/// Test builds only: does what pressing the hotkey does.
#[cfg(feature = "e2e")]
#[tauri::command]
fn quick_capture_test(app: AppHandle) {
    quick_capture(&app);
}

fn tray_notice(app: &AppHandle, state: &AppState) {
    if state.tray_notice_shown.swap(true, Ordering::SeqCst)
        || is_false(&prefs(&state.data_dir), "notify")
    {
        return;
    }
    let place = if cfg!(target_os = "macos") {
        "menu bar"
    } else {
        "tray"
    };
    let _ = app
        .notification()
        .builder()
        .title(format!("Helium Workspace is still running in the {place}"))
        .body(format!("Reminders and music keep going. Click the {place} icon to open it again, or right-click it to quit."))
        .show();
}

fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let login_label = if cfg!(target_os = "macos") {
        "Open at login"
    } else {
        "Start with Windows"
    };
    let login = CheckMenuItem::with_id(
        app,
        "login",
        login_label,
        true,
        app.autolaunch().is_enabled().unwrap_or(false),
        None::<&str>,
    )?;
    let menu = Menu::with_items(
        app,
        &[
            &MenuItem::with_id(app, "open", "Open Helium Workspace", true, None::<&str>)?,
            &MenuItem::with_id(app, "music", "Play / pause music", true, None::<&str>)?,
            &MenuItem::with_id(app, "settings", "Settings", true, None::<&str>)?,
            &login,
            &MenuItem::with_id(app, "folder", "Open data folder", true, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?,
        ],
    )?;
    if let Ok(mut item) = app.state::<AppState>().login_item.lock() {
        *item = Some(login);
    }
    TrayIconBuilder::with_id("tray")
        .icon(
            app.default_window_icon()
                .cloned()
                .ok_or_else(|| tauri::Error::AssetNotFound("window icon".into()))?,
        )
        .tooltip("Helium Workspace")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, ev| match ev.id().as_ref() {
            "open" => show_main(app),
            "music" => app.state::<AppState>().music.send(Cmd::Toggle(None)),
            "settings" => {
                show_main(app);
                let _ = app.emit_to("main", "open-settings", ());
            }
            "login" => {
                let on = !app.autolaunch().is_enabled().unwrap_or(false);
                let _ = if on {
                    app.autolaunch().enable()
                } else {
                    app.autolaunch().disable()
                };
                if let Some(i) = app
                    .state::<AppState>()
                    .login_item
                    .lock()
                    .ok()
                    .and_then(|g| g.clone())
                {
                    let _ = i.set_checked(app.autolaunch().is_enabled().unwrap_or(false));
                }
            }
            "folder" => {
                let dir = app.state::<AppState>().data_dir.clone();
                let _ = fs::create_dir_all(&dir);
                let _ = app.opener().open_path(dir.to_string_lossy(), None::<&str>);
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, ev| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = ev
            {
                show_main(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

/// Only the app's own pages may load: no websites, ever.
fn local_only(url: &tauri::Url) -> bool {
    match url.scheme() {
        "tauri" | "asset" | "about" | "data" | "blob" => true,
        "http" | "https" => url.host_str() == Some("tauri.localhost"),
        // the built-in R's frame, on a Mac and Linux, where frames are asked about here as well. It
        // cannot take the window's place: the frame is made with `sandbox` (53-r.js)
        rbox::SCHEME => url.path() == "/app/frame.html",
        _ => false,
    }
}

fn data_dir(app: &AppHandle) -> PathBuf {
    #[cfg(feature = "e2e")]
    if let Some(d) = std::env::var_os("CAL_DATA_DIR") {
        return PathBuf::from(d);
    }
    // Same folder the earlier (Electron) versions used, so your calendar carries straight over
    #[cfg(target_os = "linux")]
    let base = app.path().config_dir();
    #[cfg(not(target_os = "linux"))]
    let base = app.path().data_dir();
    let base = base.unwrap_or_else(|_| std::env::temp_dir());
    let new = base.join(DATA_FOLDER);
    // Versions up to 2.0 (and the Electron 1.x app) kept everything in "Calendar": move it across
    // once. If that folder is in use (the old app still running), keep using it, so nothing splits.
    let old = base.join("Calendar");
    if !new.exists() && old.join("calendar-data.json").exists() {
        return if fs::rename(&old, &new).is_ok() {
            new
        } else {
            old
        };
    }
    if !new.exists() && old.exists() {
        return old;
    }
    new
}
const DATA_FOLDER: &str = "Helium Workspace";

/// Settings for Windows' web view (WebView2), shared by every window: WebView2 refuses to open a
/// window whose settings differ from the ones already open. Keeps it offline and keeps timers
/// and music running while the app is hidden in the tray.
#[cfg(target_os = "windows")]
const WV2_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,AutofillServerCommunication,OptimizationHints \
    --disable-background-networking --disable-component-update --disable-domain-reliability --disable-sync \
    --no-pings --disable-background-timer-throttling --disable-renderer-backgrounding \
    --disable-backgrounding-occluded-windows --autoplay-policy=no-user-gesture-required";

/// The page's recent calls into the app (name, ms since start), for the freeze watchdog
static RECENT_CALLS: Mutex<std::collections::VecDeque<(u64, String)>> =
    Mutex::new(std::collections::VecDeque::new());
static CLOCK: std::sync::OnceLock<std::time::Instant> = std::sync::OnceLock::new();
fn ms_now() -> u64 {
    CLOCK
        .get_or_init(std::time::Instant::now)
        .elapsed()
        .as_millis() as u64
}
fn note_command(name: &str) {
    if let Ok(mut q) = RECENT_CALLS.lock() {
        if q.len() >= 4000 {
            q.pop_front();
        }
        q.push_back((ms_now(), name.to_string()));
    }
}
/// "music_volume ×212, save_data ×3" for calls in the `window` ms before `until`
fn calls_summary(until: u64, window: u64) -> String {
    let mut counts: Vec<(String, usize)> = Vec::new();
    if let Ok(q) = RECENT_CALLS.lock() {
        for (t, n) in q
            .iter()
            .filter(|(t, _)| *t + window >= until && *t <= until + 500)
        {
            let _ = t;
            match counts.iter_mut().find(|(c, _)| c == n) {
                Some(e) => e.1 += 1,
                None => counts.push((n.clone(), 1)),
            }
        }
    }
    counts.sort_by_key(|c| std::cmp::Reverse(c.1));
    if counts.is_empty() {
        return "none".into();
    }
    counts
        .iter()
        .map(|(n, c)| format!("{n} x{c}"))
        .collect::<Vec<_>>()
        .join(", ")
}

/// hang.log is trimmed to its newest part when it passes this size (checked when a line is added
/// by the page, and at start).
const HANG_LOG_MAX: u64 = 512 * 1024;
const HANG_LOG_KEEP: usize = 128 * 1024;
fn hang_log_trim(log: &Path) {
    if fs::metadata(log).map(|m| m.len()).unwrap_or(0) <= HANG_LOG_MAX {
        return;
    }
    if let Ok(all) = fs::read(log) {
        let from = all.len().saturating_sub(HANG_LOG_KEEP);
        let from = all[from..]
            .iter()
            .position(|&b| b == b'\n')
            .map_or(from, |i| from + i + 1);
        let _ = fs::write(log, &all[from..]);
    }
}
/// The page noticed that it paused (00-core.js): one line in hang.log, beside the watchdog's.
/// The note holds timings and counts only, never titles or text.
#[tauri::command]
async fn page_stall(state: State<'_, AppState>, note: String) -> Result<(), String> {
    let log = state.data_dir.join("hang.log");
    let note: String = note.chars().filter(|c| !c.is_control()).take(400).collect();
    off_the_pool(move || {
        hang_log_trim(&log);
        fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&log)
            .and_then(|mut f| {
                std::io::Write::write_all(
                    &mut f,
                    format!("[{:.1} s] {note}\n", ms_now() as f64 / 1000.0).as_bytes(),
                )
            })
            .map_err(e2s)
    })
    .await
}

/// Notes in hang.log whenever the window's thread stops answering for over 1.5 s, with what the
/// music engine was doing at that moment. Costs one tiny check every 250 ms.
fn watchdog(app: AppHandle) {
    let _ = std::thread::Builder::new().name("watchdog".into()).spawn(move || {
        let log = app.state::<AppState>().data_dir.join("hang.log");
        hang_log_trim(&log);
        let write = |text: String| {
            let _ = fs::OpenOptions::new().create(true).append(true).open(&log).and_then(|mut f| std::io::Write::write_all(&mut f, text.as_bytes()));
        };
        write(format!("--- Helium Workspace {} started\n", env!("CARGO_PKG_VERSION")));
        let pong = Arc::new(AtomicU64::new(ms_now()));
        let waiting = Arc::new(AtomicBool::new(false));
        let mut stalled_since: Option<u64> = None;
        let mut samples_this_freeze = 0;
        let mut samples_total = 0;
        loop {
            std::thread::sleep(Duration::from_millis(250));
            let now = ms_now();
            // one ping at a time, so a frozen window doesn't pile them up
            if !waiting.swap(true, Ordering::SeqCst) {
                let (p, w) = (pong.clone(), waiting.clone());
                let _ = app.run_on_main_thread(move || {
                    p.store(ms_now(), Ordering::Relaxed);
                    w.store(false, Ordering::SeqCst);
                });
            }
            let last = pong.load(Ordering::Relaxed);
            let frozen_for = now.saturating_sub(last);
            if frozen_for > 1500 {
                let first = stalled_since.is_none();
                if first {
                    stalled_since = Some(last);
                    samples_this_freeze = 0;
                }
                // a stack snapshot when it starts, then again 4 s and 12 s in
                let due = (samples_this_freeze == 0) || (samples_this_freeze == 1 && frozen_for > 5500) || (samples_this_freeze == 2 && frozen_for > 13500);
                if due && samples_total < 15 {
                    samples_this_freeze += 1;
                    samples_total += 1;
                    let stack = hangprobe::window_thread_stack();
                    let music = match crate::audio::BUSY.lock().ok().and_then(|b| *b) {
                        Some((t, what)) => format!("busy with '{what}' for {} ms", t.elapsed().as_millis()),
                        None => "idle".into(),
                    };
                    let mut text = format!(
                        "[{:.1} s] window not answering for {:.1} s; music engine {music}; music events sent so far {}\n  page calls in the 3 s before: {}\n  window thread stack:\n",
                        last as f64 / 1000.0,
                        frozen_for as f64 / 1000.0,
                        crate::audio::EVENTS_SENT.load(Ordering::Relaxed),
                        calls_summary(last, 3000)
                    );
                    for line in stack.iter().take(48) {
                        text.push_str("    ");
                        text.push_str(line);
                        text.push('\n');
                    }
                    write(text);
                }
            } else if let Some(since) = stalled_since.take() {
                write(format!("[{:.1} s] window answering again after {:.1} s; page calls during the freeze: {}\n", now as f64 / 1000.0, now.saturating_sub(since) as f64 / 1000.0, calls_summary(now, now.saturating_sub(since) + 500)));
            }
        }
    });
}

/// Where crash.log goes: the Calendar data folder, worked out without Tauri so it works even when Tauri can't start.
fn crash_log_path() -> PathBuf {
    let base = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config")))
        .unwrap_or_else(std::env::temp_dir);
    let new = base.join(DATA_FOLDER);
    if new.exists() || !base.join("Calendar").exists() {
        new.join("crash.log")
    } else {
        base.join("Calendar").join("crash.log")
    }
}

/// Records a start-up failure in crash.log and tells the person, instead of closing silently.
fn report_crash(msg: &str) {
    let path = crash_log_path();
    let _ = fs::create_dir_all(path.parent().unwrap_or(&path));
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let line = format!(
        "[{secs}] Calendar {} on {}: {msg}\n",
        env!("CARGO_PKG_VERSION"),
        std::env::consts::OS
    );
    let _ = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .and_then(|mut f| std::io::Write::write_all(&mut f, line.as_bytes()));
    #[cfg(target_os = "windows")]
    {
        #[link(name = "user32")]
        extern "system" {
            fn MessageBoxW(
                hwnd: *mut core::ffi::c_void,
                text: *const u16,
                caption: *const u16,
                kind: u32,
            ) -> i32;
        }
        let wide = |t: &str| t.encode_utf16().chain(Some(0)).collect::<Vec<u16>>();
        let text = wide(&format!(
            "{msg}\n\nDetails were saved to:\n{}",
            path.display()
        ));
        let caption = wide("Helium Workspace");
        unsafe {
            MessageBoxW(
                std::ptr::null_mut(),
                text.as_ptr(),
                caption.as_ptr(),
                0x10, /* error icon */
            )
        };
    }
    #[cfg(not(target_os = "windows"))]
    eprintln!("{msg} (saved to {})", path.display());
}

fn crash(msg: &str) -> ! {
    report_crash(msg);
    std::process::exit(1)
}

fn main() {
    // the YouTube re-route's capture helper is this exe too, and never starts the app (reroute.rs)
    if let Some(code) = reroute::helper_main() {
        std::process::exit(code);
    }
    std::panic::set_hook(Box::new(|info| {
        report_crash(&format!(
            "Helium Workspace hit a problem and has to close.\n{info}"
        ))
    }));
    let context = tauri::generate_context!();
    // the YouTube player runs as a second copy of this program (see player.rs)
    if let Some(req) = player::claim() {
        #[cfg(target_os = "windows")]
        player::run(req, context, WV2_ARGS);
        #[cfg(not(target_os = "windows"))]
        player::run(req, context, "");
        return;
    }
    hangprobe::remember_window_thread();
    let started = Instant::now();
    tauri::Builder::default()
        // heliumlive2d://… serves only <data>/live2d: the Cubism Core the user added and imported models
        // 2.9: Library files, pictures, videos and music, sealed or plain, with ranges (lockfiles.rs).
        // Only the main window may read it: a Watch tab or any other webview is refused.
        .register_asynchronous_uri_scheme_protocol(lockfiles::SCHEME, |ctx, req, responder| {
            let refuse = |code: u16| {
                tauri::http::Response::builder()
                    .status(code)
                    .body(Vec::new())
                    .unwrap_or_default()
            };
            if ctx.webview_label() != "main" {
                responder.respond(refuse(403));
                return;
            }
            let Some(dir) = ctx
                .app_handle()
                .try_state::<AppState>()
                .map(|s| s.data_dir.clone())
            else {
                responder.respond(refuse(503));
                return;
            };
            let path = req.uri().path().to_string();
            let range = req
                .headers()
                .get("range")
                .and_then(|v| v.to_str().ok())
                .map(str::to_string);
            // decrypting can take a moment: never on the window's thread
            std::thread::spawn(move || {
                let s = lockfiles::serve(&dir, &path, range.as_deref());
                let mut r = tauri::http::Response::builder()
                    .status(s.status)
                    .header("Content-Type", s.mime)
                    .header("Accept-Ranges", "bytes")
                    .header("X-Content-Type-Options", "nosniff")
                    .header("Access-Control-Allow-Origin", "*")
                    // the page's readers (pdf.js, the media elements) need these to read in ranges
                    .header(
                        "Access-Control-Expose-Headers",
                        "Content-Range, Content-Length, Accept-Ranges",
                    )
                    .header("Cache-Control", "no-store");
                if let Some((a, b, len)) = s.range {
                    r = r.header("Content-Range", format!("bytes {a}-{b}/{len}"));
                }
                responder.respond(r.body(s.body).unwrap_or_default());
            });
        })
        // 3.6: the sealed frame of the built-in R and its packages (rbox.rs), for the main window only
        .register_asynchronous_uri_scheme_protocol(rbox::SCHEME, |ctx, req, responder| {
            let app = ctx.app_handle().clone();
            let ours = ctx.webview_label() == "main";
            let path = req.uri().path().to_string();
            // a package may be fetched: never on the window's thread
            std::thread::spawn(move || {
                let s = match app.try_state::<AppState>() {
                    Some(st) if ours => rbox::serve(&st.data_dir, &lsp_resource_dirs(&app), &path),
                    _ => rbox::Served {
                        status: 403,
                        mime: "text/plain",
                        body: Vec::new(),
                    },
                };
                responder.respond(
                    tauri::http::Response::builder()
                        .status(s.status)
                        .header("Content-Type", s.mime)
                        .header("Content-Security-Policy", rbox::POLICY)
                        .header("X-Content-Type-Options", "nosniff")
                        .header("Referrer-Policy", "no-referrer")
                        .header("Cache-Control", "no-store")
                        .body(s.body)
                        .unwrap_or_default(),
                );
            });
        })
        .register_uri_scheme_protocol(live2d::SCHEME, |ctx, req| {
            let found = ctx
                .app_handle()
                .try_state::<AppState>()
                .and_then(|s| live2d::serve(&s.data_dir, req.uri().path()));
            match found {
                Some((body, mime)) => tauri::http::Response::builder()
                    .header("Content-Type", mime)
                    // only the core is served as a script; a model file can never run as one
                    .header("X-Content-Type-Options", "nosniff")
                    .header("Access-Control-Allow-Origin", "*")
                    .header("Cache-Control", "no-store")
                    .body(body)
                    .unwrap_or_else(|_| tauri::http::Response::new(Vec::new())),
                None => tauri::http::Response::builder()
                    .status(404)
                    .body(Vec::new())
                    .unwrap_or_else(|_| tauri::http::Response::new(Vec::new())),
            }
        })
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            show_main(app);
            files_opened(
                app,
                args.into_iter().skip(1).map(|a| Path::new(&cwd).join(a)),
            );
        }))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                        if is_privacy_shortcut(app, shortcut) {
                            privacy_on_now(app);
                        } else {
                            quick_capture(app);
                        }
                    }
                })
                .build(),
        )
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--hidden"]),
        ))
        .invoke_handler({
            let handler: Box<dyn Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool + Send + Sync> =
                Box::new(tauri::generate_handler![
                    load_data,
                    data_status,
                    update_about,
                    update_check,
                    update_download,
                    update_cancel,
                    update_install,
                    update_finished,
                    save_data,
                    open_data_folder,
                    copy_text,
                    copy_image,
                    save_file,
                    import_ics,
                    notify,
                    apply_settings,
                    get_login,
                    set_login,
                    music_list,
                    music_add,
                    music_read,
                    music_remove,
                    music_play,
                    music_play_tracks,
                    music_set_tracks,
                    music_next,
                    music_prev,
                    music_toggle,
                    music_stop,
                    music_volume,
                    music_state,
                    music_debug,
                    music_stations,
                    app_ready,
                    library_folder,
                    library_import,
                    library_save,
                    library_upload_begin,
                    library_upload_part,
                    library_upload_end,
                    library_upload_abort,
                    library_reveal,
                    toggle_fullscreen,
                    set_fullscreen,
                    is_fullscreen,
                    youtube_playlist,
                    youtube_playlist_progress,
                    player_start,
                    player_send,
                    player_status,
                    mail_setup,
                    mail_check,
                    mail_forget,
                    seq_blast_put,
                    seq_blast_check,
                    seq_blast_status,
                    seq_blast_result,
                    seq_alignments,
                    seq_taxonomy,
                    #[cfg(feature = "watch")]
                    watch_open,
                    #[cfg(feature = "watch")]
                    watch_bounds,
                    #[cfg(feature = "watch")]
                    watch_shown,
                    #[cfg(feature = "watch")]
                    watch_go,
                    #[cfg(feature = "watch")]
                    watch_download_allow,
                    download_show,
                    code_bytecode,
                    #[cfg(feature = "watch")]
                    watch_step,
                    #[cfg(feature = "watch")]
                    watch_pause,
                    #[cfg(feature = "watch")]
                    watch_hide_all,
                    #[cfg(feature = "watch")]
                    watch_close,
                    #[cfg(feature = "watch")]
                    watch_unload,
                    #[cfg(feature = "watch")]
                    watch_suspend,
                    #[cfg(feature = "watch")]
                    watch_mute,
                    #[cfg(feature = "watch")]
                    watch_keeper,
                    #[cfg(feature = "watch")]
                    watch_tabs,
                    #[cfg(feature = "watch")]
                    watch_clear_data,
                    #[cfg(feature = "watch")]
                    watch_profile_size,
                    #[cfg(feature = "watch")]
                    watch_open_in_opera_gx,
                    #[cfg(all(feature = "watch", feature = "e2e"))]
                    watch_test_base,
                    webapp_open,
                    import_share,
                    live2d_status,
                    live2d_add_core,
                    live2d_remove_core,
                    live2d_import_model,
                    share_pack,
                    share_unpack,
                    reroute_start,
                    reroute_stop,
                    reroute_status,
                    code_to_vscode,
                    code_list,
                    lsp_status,
                    mcp_set,
                    mcp_status,
                    mcp_answer,
                    page_stall,
                    lsp_start,
                    lsp_send,
                    lsp_stop,
                    lsp_reset,
                    r_online,
                    r_box_stop,
                    r_packages,
                    r_files,
                    r_file_read,
                    r_file_write,
                    r_file_delete,
                    r_status,
                    r_pick,
                    r_start,
                    r_forbid,
                    r_send,
                    r_sheet,
                    r_stop,
                    code_read,
                    code_write,
                    code_create,
                    code_rename,
                    code_delete,
                    code_undelete,
                    code_open_vscode,
                    code_from_vscode,
                    ads_token_status,
                    ads_token_set,
                    ads_token_forget,
                    share_seal,
                    share_open,
                    lock_status,
                    lock_setup,
                    lock_unlock,
                    aloud_voices,
                    aloud_say,
                    narrator_line,
                    narrator_call,
                    lock_hello_status,
                    lock_hello_on,
                    lock_hello_unlock,
                    lock_hello_off,
                    lock_recover,
                    lock_change,
                    lock_check,
                    lock_now,
                    lock_disable,
                    lock_restart,
                    lock_reminders,
                    lock_seal_text,
                    lock_open_text,
                    phone_status,
                    phone_choose,
                    phone_start,
                    phone_stop,
                    box_make,
                    box_open,
                    box_seal,
                    box_rekey,
                    box_close,
                    box_seal_files,
                    box_free_files,
                    box_drop_files,
                    box_forget_search,
                    box_copies,
                    box_copy_read,
                    box_copy_write,
                    library_set_text,
                    system_status,
                    system_apps,
                    system_set,
                    vault_status,
                    vault_create,
                    vault_unlock,
                    vault_recover,
                    vault_lock,
                    vault_change_password,
                    vault_set_idle,
                    vault_add,
                    vault_add_library,
                    vault_read,
                    vault_export,
                    vault_open,
                    vault_rename,
                    vault_delete_originals,
                    vault_new,
                    vault_save,
                    vault_choose_place,
                    vault_move,
                    vault_hide_names,
                    vault_delete_kept,
                    vault_show,
                    vault_arrivals,
                    vault_visit,
                    vault_delete,
                    vault_pick,
                    vault_lock_file,
                    vault_unlock_file,
                    vault_show_folder,
                    stt_status,
                    stt_transcribe,
                    stt_cancel,
                    stt_download,
                    stt_import,
                    stt_remove,
                    music_outputs,
                    music_output,
                    library_starter,
                    library_remove,
                    library_text,
                    library_epub,
                    library_search,
                    search_query,
                    online_search,
                    online_books,
                    online_download,
                    online_download_stop,
                    youtube_titles,
                    online_free_copy,
                    news_feed,
                    launcher_scan,
                    launcher_pick,
                    launcher_open,
                    launcher_icons,
                    open_task_manager,
                    projects_list,
                    projects_add,
                    projects_remove,
                    projects_rename,
                    devlinks_installed,
                    project_open_vscode,
                    project_open_github_desktop,
                    github_desktop_clone,
                    project_git_status,
                    project_todos,
                    gh_actions_status,
                    gh_actions_token_save,
                    gh_actions_token_forget,
                    gh_actions_token_saved,
                    import_trello,
                    import_markdown_folder,
                    library_pdf_protect,
                    quick_capture_set,
                    privacy_get,
                    privacy_set,
                    open_snipping_tool,
                    quick_capture_done,
                    open_terminal,
                    backup_list,
                    backup_now,
                    backup_restore,
                    backup_import,
                    export_everything,
                    library_open,
                    office_read,
                    office_write,
                    office_look,
                    office_fonts_missing,
                    office_font,
                    office_arrivals,
                    office_screens,
                    office_show,
                    office_show_end,
                    alarm_ring,
                    alarm_stop,
                    weather_search,
                    weather_forecast,
                    open_external,
                    media_folder,
                    media_add,
                    media_add_paths,
                    media_save,
                    media_from_clipboard,
                    clipboard_peek,
                    media_prune,
                    doc_media_save,
                    doc_media_tidy,
                    #[cfg(feature = "e2e")]
                    test_report,
                    #[cfg(feature = "e2e")]
                    test_exit,
                    #[cfg(feature = "e2e")]
                    test_mem,
                    #[cfg(feature = "e2e")]
                    test_proc_counts,
                    #[cfg(feature = "e2e")]
                    test_notify_log,
                    #[cfg(feature = "e2e")]
                    test_notify_log_clear,
                    #[cfg(feature = "e2e")]
                    test_site_drop,
                    #[cfg(feature = "e2e")]
                    test_privacy_hotkey,
                    #[cfg(feature = "e2e")]
                    test_window_title,
                    #[cfg(feature = "e2e")]
                    test_lsp_count,
                    #[cfg(feature = "e2e")]
                    test_mcp_waiting,
                    #[cfg(feature = "e2e")]
                    test_mcp_talk,
                    #[cfg(feature = "e2e")]
                    test_lock_forget,
                    #[cfg(all(feature = "e2e", feature = "watch"))]
                    test_watch_drop_keeper,
                    #[cfg(feature = "e2e")]
                    test_dir_files,
                    #[cfg(feature = "e2e")]
                    test_file_has,
                    #[cfg(feature = "e2e")]
                    test_open_file,
                    #[cfg(feature = "e2e")]
                    test_read_bytes,
                    #[cfg(feature = "e2e")]
                    test_devlinks_hide,
                    #[cfg(feature = "e2e")]
                    test_window_url,
                    #[cfg(feature = "e2e")]
                    test_window_eval,
                    #[cfg(feature = "e2e")]
                    test_emit,
                    #[cfg(feature = "e2e")]
                    test_window_close,
                    #[cfg(feature = "e2e")]
                    quick_capture_test
                ]);
            // note each call for the freeze watchdog, then run it as normal
            move |invoke: tauri::ipc::Invoke<tauri::Wry>| {
                note_command(invoke.message.command());
                handler(invoke)
            }
        })
        .setup(move |app| {
            let handle = app.handle().clone();
            let dir = data_dir(&handle);
            let _ = fs::create_dir_all(&dir);
            library::clean_incoming(&dir); // parts of dropped files a crash left behind
            let p = prefs(&dir);
            // an update that closed a hidden Helium opens a visible one, so it is seen to have worked
            let hidden = std::env::args().any(|a| a == "--hidden") && !updates::was_started(&dir);
            let music = audio::start(handle.clone(), dir.join("music"))
                .map_err(|e| format!("could not start the music engine: {e}"))?;
            // 2.9: pictures, videos and Library files are served by the heliumfile: scheme (main window
            // only, sealed or plain); the asset protocol serves nothing, so no other webview reads them
            // the workspace lock is read before anything else touches the data folder
            lock::init(&dir);
            // what was deleted from Library › Code last time is really deleted now
            code::empty_trash(&dir);
            let search = search::start(&dir);
            // lets Windows show notifications when the app runs from its zip folder (toast_id.rs)
            if let Err(e) = toast_id::register(&dir) {
                eprintln!("notifications: could not register the app with Windows: {e}");
            }
            // copies opened from the vault in other programs never outlive a run of the app
            vault::clear_open_dir();
            let vault = Arc::new(vault::Vault::default());
            vault.set_place(vault_default_place(&handle));
            // a vault file or locked file that was double-clicked; the page asks for it when ready
            vault.arrive(std::env::args_os().skip(1).map(PathBuf::from));
            office::arrive(std::env::args_os().skip(1).map(PathBuf::from));
            let on_lock = handle.clone();
            vault.start_watcher(move |unsaved| {
                let _ = on_lock.emit("vault-locked", unsaved);
            });
            reroute::init(dir.clone());
            let dir_for_privacy = dir.clone();
            app.manage(AppState {
                stt: stt::Stt::default(),
                updates: updates::Updates::default(),
                vault,
                system: system::Kept::default(),
                search,
                backup_checked: Mutex::new(None),
                data_dir: dir,
                player: player::Host::new(),
                started,
                hidden_start: hidden,
                ready: AtomicBool::new(false),
                close_to_tray: AtomicBool::new(!is_false(&p, "closeToTray")),
                tray_notice_shown: AtomicBool::new(false),
                save_lock: Mutex::new(()),
                read_only: AtomicBool::new(false),
                load_note: Mutex::new(None),
                login_item: Mutex::new(None),
                music,
                privacy: privacy::Privacy::new(privacy::read(&dir_for_privacy)),
                privacy_key: Mutex::new(None),
                lsp: Arc::new(lsp::Servers::default()),
                mcp: Arc::new(mcp::Door::new(&dir_for_privacy)),
            });
            privacy_register_hotkey(&handle);

            let light = p.get("theme").and_then(|t| t.as_str()) == Some("light");
            let (r, g, b) = if light { LIGHT_BG } else { DARK_BG };
            let bg = tauri::window::Color(r, g, b, 255);

            // Splash first, so it's on screen while the main window loads behind it
            if !hidden && !is_false(&p, "splash") {
                #[allow(unused_mut)]
                let mut splash =
                    WebviewWindowBuilder::new(app, "splash", WebviewUrl::App("splash.html".into()))
                        .title("Helium Workspace")
                        .inner_size(400.0, 440.0)
                        .resizable(false)
                        .decorations(false)
                        .center()
                        .always_on_top(true)
                        .skip_taskbar(true)
                        .background_color(tauri::window::Color(11, 12, 15, 255))
                        .on_navigation(local_only);
                // WebView2 needs every window to use the same settings, or the next one fails to open
                #[cfg(target_os = "windows")]
                {
                    splash = splash.additional_browser_args(WV2_ARGS);
                }
                splash
                    .build()
                    .map_err(|e| format!("could not open the splash window: {e}"))?;
            }

            // On a Mac the window starts from a configuration, because that is the only way to place its
            // red, yellow and green buttons: the builder's own traffic_light_position is for a page
            // that is the window's whole content, and Helium's is a panel in it (Watch, decision 025).
            #[cfg(target_os = "macos")]
            let start = {
                let place = tauri::utils::config::WindowConfig {
                    label: "main".into(),
                    url: WebviewUrl::App("index.html".into()),
                    title_bar_style: tauri::TitleBarStyle::Overlay,
                    hidden_title: true,
                    // level with the middle of the page's own 52-point bar
                    traffic_light_position: Some(tauri::utils::config::LogicalPosition {
                        x: 18.0,
                        y: 24.0,
                    }),
                    ..Default::default()
                };
                WebviewWindowBuilder::from_config(app, &place)
                    .map_err(|e| format!("could not prepare the main window: {e}"))?
            };
            #[cfg(not(target_os = "macos"))]
            let start =
                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()));
            let mut main = start
                .title("Helium Workspace")
                .inner_size(1280.0, 820.0)
                .min_inner_size(760.0, 520.0)
                .center()
                .visible(false)
                .background_color(bg)
                .zoom_hotkeys_enabled(false)
                .disable_drag_drop_handler()
                .on_new_window({
                    let h = handle.clone();
                    move |url, _features| {
                        let host = url.host_str().unwrap_or("").to_string();
                        if url.scheme() == "https"
                            && (host == "accounts.spotify.com"
                                || host == "challenge.spotify.com"
                                || host.ends_with(".spotify.com")
                                    && url.path().starts_with("/login"))
                        {
                            return tauri::webview::NewWindowResponse::Allow;
                            // Spotify's sign-in, for full songs in its player
                        }
                        if url.scheme() == "https" {
                            let_browser_come_forward();
                            let _ = h.opener().open_url(url.as_str(), None::<&str>);
                            // e.g. "Watch on YouTube"
                        }
                        tauri::webview::NewWindowResponse::Deny
                    }
                })
                .on_navigation(local_only);
            #[cfg(not(target_os = "macos"))]
            {
                main = main.decorations(false); // the page draws its own title bar and window buttons
            }
            #[cfg(target_os = "windows")]
            {
                // Keep WebView2 offline and keep timers and music running while hidden in the tray
                main = main.additional_browser_args(WV2_ARGS);
            }
            if light {
                main = main.theme(Some(tauri::Theme::Light));
            }
            let win = main
                .build()
                .map_err(|e| format!("could not open the main window: {e}"))?;
            if let Some(z) = p.get("zoom").and_then(|z| z.as_f64()) {
                if (0.7..=1.6).contains(&z) {
                    let _ = win.set_zoom(z);
                }
            }

            build_tray(&handle)?;

            watchdog(handle.clone());

            // Safety net: if the page never reports in, show the window anyway
            let h2 = handle.clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_secs(6));
                let st = h2.state::<AppState>();
                reveal(&h2, &st);
            });
            Ok(())
        })
        .on_webview_event(|webview, event| {
            if let tauri::WebviewEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                site_drop(webview.app_handle(), webview.label(), paths.clone());
            }
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                let app = window.app_handle();
                let state = app.state::<AppState>();
                if state.close_to_tray.load(Ordering::Relaxed) {
                    api.prevent_close();
                    let _ = window.hide();
                    tray_notice(app, &state);
                } else {
                    app.exit(0);
                }
            }
        })
        .build(context)
        .unwrap_or_else(|e| crash(&format!("Helium Workspace could not start: {e}")))
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                leaving(app);
            }
            // macOS hands double-clicked files over as an event, not as arguments
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = &event {
                show_main(app);
                files_opened(app, urls.iter().filter_map(|u| u.to_file_path().ok()));
            }
            // stay alive in the tray when the window is hidden
            if let tauri::RunEvent::ExitRequested {
                api, code: None, ..
            } = event
            {
                api.prevent_exit();
            }
        });
}

/// What Helium does before it closes, by itself or for an update: wipe the vault key, delete copies
/// opened from it, stop its watcher and the programs Helium runs.
fn leaving(app: &AppHandle) {
    if let Some(state) = app.try_state::<AppState>() {
        state.vault.shutdown();
        state.lsp.stop_all();
        state.mcp.stop();
    }
    rproc::stop(None);
    phone::stop();
    // the YouTube re-route ends and WebView2's sessions are unmuted again
    reroute::stop();
}

// ---------------------------------------------------------------- 3.2: updates (updates.rs)

/// This version, and whether this copy can update itself.
#[tauri::command]
fn update_about(app: AppHandle) -> Value {
    updates::about(&app)
}
/// Looks on GitHub for a newer version (needs internet); `null` when there is none.
#[tauri::command]
async fn update_check(app: AppHandle, state: State<'_, AppState>) -> Result<Option<Value>, String> {
    let closing = app.clone();
    updates::check(&app, &state.updates, move || {
        leaving(&closing);
        closing.cleanup_before_exit();
    })
    .await
}
/// Downloads the version the check found, with `update-progress` events.
#[tauri::command]
async fn update_download(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    updates::download(&app, &state.updates, &state.data_dir).await
}
#[tauri::command]
fn update_cancel(state: State<'_, AppState>) {
    updates::cancel(&state.updates);
}
/// Backs up, installs and opens the new version. The page saves first. Runs off the window's thread:
/// on a Mac the plugin may need that thread to ask for permission.
#[tauri::command(async)]
fn update_install(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    updates::install(&app, &state.updates, &state.data_dir)?;
    #[cfg(feature = "e2e")]
    if std::env::var_os("CAL_TEST_UPDATE_STAY").is_some() {
        return Ok(());
    }
    app.request_restart();
    Ok(())
}
/// Once after an update: `{ from, to, ok }`.
#[tauri::command]
fn update_finished(app: AppHandle, state: State<'_, AppState>) -> Option<Value> {
    updates::finished(&state.data_dir, &app.package_info().version.to_string())
}

// ---------------------------------------------------------------- 2.9 item 25: language servers

/// Where Helium's own files are: the resource folder, then the exe's own folder (the portable
/// app keeps `lsp/` beside it).
fn lsp_resource_dirs(app: &AppHandle) -> Vec<PathBuf> {
    let mut v = Vec::new();
    if let Ok(r) = app.path().resource_dir() {
        v.push(r);
    }
    if let Some(d) = std::env::current_exe()
        .ok()
        .and_then(|e| e.parent().map(Path::to_path_buf))
    {
        v.push(d);
    }
    v
}
fn lsp_find(app: &AppHandle, lang: lsp::Lang) -> Result<lsp::Found, String> {
    let mut last = Err("No language server was found.".to_string());
    for d in lsp_resource_dirs(app) {
        last = lsp::find(lang, &d);
        if last.is_ok() {
            break;
        }
    }
    last
}
/// Whether a server for this language can be started here, and anything to say about it.
#[tauri::command]
async fn lsp_status(app: AppHandle, lang: String) -> Result<Value, String> {
    let lang = lsp::Lang::parse(&lang).ok_or("That is not a language Helium has a server for.")?;
    off_the_pool(move || {
        Ok(match lsp_find(&app, lang) {
            Ok(f) => json!({ "found": true, "note": f.note }),
            Err(m) => json!({ "found": false, "message": m }),
        })
    })
    .await
}
/// Starts the server for `lang` in the folder the Code tab works in (or returns the one already
/// running there). The page never names a program or a path.
#[tauri::command]
async fn lsp_start(
    app: AppHandle,
    state: State<'_, AppState>,
    lang: String,
    project: Option<String>,
) -> Result<Value, String> {
    let lang = lsp::Lang::parse(&lang).ok_or("That is not a language Helium has a server for.")?;
    let place = code_place(&state, project.as_deref())?;
    let sealed = project.is_none() && lock::enabled();
    let servers = state.lsp.clone();
    servers.start_reaper();
    let out = app.clone();
    off_the_pool(move || {
        fs::create_dir_all(&place.root).map_err(e2s)?;
        let found = lsp_find(&app, lang)?;
        let note = found.note;
        let errs = servers.clone();
        let id = servers.start(lang, &place.root, found, move |id, msg| {
            let error = if msg.is_none() {
                lsp::friendly_error(lang, &errs.errors(id))
            } else {
                String::new()
            };
            if msg.is_none() {
                errs.stop(id); // reap the process and its error lines
            }
            let _ = out.emit_to(
                "main",
                "lsp-msg",
                json!({ "id": id, "msg": msg, "error": error }),
            );
        })?;
        Ok(json!({ "id": id, "note": note, "sealed": sealed }))
    })
    .await
}
#[tauri::command]
async fn lsp_send(state: State<'_, AppState>, id: u32, msg: String) -> Result<(), String> {
    let servers = state.lsp.clone();
    off_the_pool(move || servers.send(id, &msg)).await
}
#[tauri::command]
async fn lsp_stop(state: State<'_, AppState>, id: u32) -> Result<(), String> {
    let servers = state.lsp.clone();
    off_the_pool(move || {
        servers.stop(id);
        Ok(())
    })
    .await
}
/// The page has (re)loaded: servers it started before are its no longer.
#[tauri::command]
async fn lsp_reset(state: State<'_, AppState>) -> Result<(), String> {
    let servers = state.lsp.clone();
    off_the_pool(move || {
        servers.stop_all();
        Ok(())
    })
    .await
}
// ---------------------------------------------------------------- 3.6 R (rbox.rs, rproc.rs)

/// Whether packages for the built-in R may be fetched from the internet.
/// Stops the built-in R's worker `n`: what it is doing, or (`end`) the worker as a whole.
#[tauri::command]
fn r_box_stop(n: u64, end: bool) {
    rbox::stop(n, end);
}
#[tauri::command]
fn r_online(on: bool) {
    rbox::set_online(on);
}
/// The packages kept on disk: `{ count, size }`. `forget`: ask for the newest lists next time;
/// `clear`: remove them all.
#[tauri::command]
async fn r_packages(
    state: State<'_, AppState>,
    forget: bool,
    clear: bool,
) -> Result<Value, String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        if clear {
            rbox::remove_all(&dir)?;
        } else if forget {
            rbox::forget_lists(&dir);
        }
        let (count, size) = rbox::kept(&dir);
        Ok(json!({ "count": count, "size": size }))
    })
    .await
}
#[tauri::command]
async fn r_files(state: State<'_, AppState>) -> Result<Value, String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        Ok(rbox::files(&dir)
            .into_iter()
            .map(|(n, b)| json!({ "n": n, "b": b }))
            .collect())
    })
    .await
}
#[tauri::command]
async fn r_file_read(
    state: State<'_, AppState>,
    name: String,
) -> Result<tauri::ipc::Response, String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || rbox::file_read(&dir, &name))
        .await
        .map(tauri::ipc::Response::new)
}
/// 3.7.1 Read aloud: the voices Helium can speak with itself (Windows); empty elsewhere.
#[tauri::command]
async fn aloud_voices() -> Result<Vec<aloud::Voice>, String> {
    off_the_pool(|| Ok(aloud::voices())).await
}
/// 3.7.1 Read aloud: one sentence as a WAV file.
#[tauri::command]
async fn aloud_say(text: String, voice: String, rate: f64) -> Result<tauri::ipc::Response, String> {
    off_the_pool(move || aloud::wav(&text, &voice, rate))
        .await
        .map(tauri::ipc::Response::new)
}
/// 3.8 the narrator: one of its lines, spoken beforehand, as a WAV file.
#[tauri::command]
async fn narrator_line(voice: String, id: String) -> Result<tauri::ipc::Response, String> {
    off_the_pool(move || narrator::wav(&voice, &id))
        .await
        .map(tauri::ipc::Response::new)
}
/// 3.8 the narrator: whether a program uses the microphone now, as in a call (Windows; false elsewhere).
#[tauri::command]
async fn narrator_call() -> Result<bool, String> {
    off_the_pool(|| Ok(system::mic_in_use())).await
}
/// Saves one of R's files. The bytes are the body, the name is in `x-name`, percent-encoded.
#[tauri::command]
async fn r_file_write(
    state: State<'_, AppState>,
    request: tauri::ipc::Request<'_>,
) -> Result<(), String> {
    let name = percent_decode(
        request
            .headers()
            .get("x-name")
            .and_then(|v| v.to_str().ok())
            .ok_or("no name")?,
    );
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("no file".into());
    };
    let (dir, bytes) = (state.data_dir.clone(), bytes.clone());
    off_the_pool(move || rbox::file_write(&dir, &name, &bytes)).await
}
#[tauri::command]
async fn r_file_delete(state: State<'_, AppState>, name: String) -> Result<(), String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || rbox::file_delete(&dir, &name)).await
}
/// The R on this computer: found, allowed, and where it works.
#[tauri::command]
async fn r_status(state: State<'_, AppState>) -> Result<Value, String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || Ok(rproc::status(&dir))).await
}
/// The person picks another R, or the folder R works in. `what`: "program", "folder", or "usual"
/// to go back to what Helium finds by itself.
#[tauri::command]
async fn r_pick(app: AppHandle, state: State<'_, AppState>, what: String) -> Result<Value, String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        match what.as_str() {
            "program" => {
                let picked = app
                    .dialog()
                    .file()
                    .set_title("Pick R (the file called R or R.exe)")
                    .blocking_pick_file()
                    .and_then(|f| f.into_path().ok());
                if let Some(f) = picked {
                    rproc::set_picked(&dir, Some(rproc::from_pick(&f)?))?;
                }
            }
            "folder" => {
                if let Some(f) = pick_folder_for(&app, "The folder R works in", "CAL_TEST_PICK_R") {
                    rproc::set_folder(&dir, Some(f))?;
                }
            }
            "usual" => {
                rproc::set_picked(&dir, None)?;
                rproc::set_folder(&dir, None)?;
            }
            _ => return Err("not a choice".into()),
        }
        Ok(rproc::status(&dir))
    })
    .await
}
/// Starts the R on this computer: `{ id, kept }`, or `{ refused: true }` when the person said no.
/// The first time, a system window asks; the page cannot answer it. What R prints comes as `r-out`
/// events `{ id, text }`, with `text: null` when it has ended.
#[tauri::command]
async fn r_start(app: AppHandle, state: State<'_, AppState>, keep: bool) -> Result<Value, String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        let program = rproc::find(&dir).ok_or("R was not found on this computer. Install it from r-project.org, or pick it yourself.")?;
        if !rproc::is_allowed(&dir, &program) {
            if !ask_about_r(&app, &program) {
                return Ok(json!({ "refused": true }));
            }
            rproc::allow(&dir, Some(&program))?;
        }
        let (work, chosen) = rproc::folder(&dir);
        if lock::enabled() && !chosen {
            // Helium's own folder is encrypted then, and R would see scrambled files
            return Err("The workspace lock is on, so the R on this PC needs a folder of its own. Pick one under Files, or use the built-in R.".into());
        }
        let out = app.clone();
        let s = rproc::start(&program, &work, keep, move |id, text| {
            let _ = out.emit_to("main", "r-out", json!({ "id": id, "text": text }));
        })?;
        Ok(json!({ "id": s.id, "kept": s.kept.map(|p| p.display().to_string().replace('\\', "/")) }))
    })
    .await
}
fn ask_about_r(app: &AppHandle, program: &Path) -> bool {
    #[cfg(feature = "e2e")]
    if let Ok(answers) = std::env::var("CAL_TEST_R_ASK") {
        // "no,yes": one answer for each time it is asked, and the last one from then on
        static ASKED: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
        let n = ASKED.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let list: Vec<&str> = answers.split(',').collect();
        return list.get(n).or(list.last()) == Some(&"yes");
    }
    use tauri_plugin_dialog::{MessageDialogButtons, MessageDialogKind};
    app.dialog()
        .message(format!(
            "Let Helium run R from this place?\n\n{}\n\nCode you run in it can do whatever a program can: read, change and delete your files, and use the internet. Only run code you trust. The built-in R cannot do any of this.",
            program.display()
        ))
        .title("Helium Workspace")
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom(
            "Let it run".into(),
            "No".into(),
        ))
        .blocking_show()
}
/// Takes back the yes, and ends R.
#[tauri::command]
async fn r_forbid(state: State<'_, AppState>) -> Result<Value, String> {
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        rproc::stop(None);
        rproc::allow(&dir, None)?;
        Ok(rproc::status(&dir))
    })
    .await
}
#[tauri::command]
async fn r_send(id: u32, line: String) -> Result<(), String> {
    off_the_pool(move || rproc::send(id, &line)).await
}
#[tauri::command]
async fn r_sheet(id: u32, name: String, csv: String) -> Result<(), String> {
    off_the_pool(move || rproc::put_sheet(id, &name, &csv)).await
}
/// Ends the R on this computer. No id: whichever is running (the page has loaded again).
#[tauri::command]
async fn r_stop(id: Option<u32>) -> Result<(), String> {
    off_the_pool(move || {
        rproc::stop(id);
        Ok(())
    })
    .await
}

/// Scripted tests only: how many servers are running.
#[cfg(feature = "e2e")]
#[tauri::command]
fn test_lsp_count(state: State<'_, AppState>) -> usize {
    state.lsp.count()
}

// ---------------------------------------------------------------- 3.0 Assistants (mcp.rs)

/// Where the helium-mcp program is: Helium's resource folder, or beside the portable exe.
fn mcp_helper(app: &AppHandle) -> Option<PathBuf> {
    #[cfg(feature = "e2e")]
    if let Some(p) = std::env::var_os("CAL_TEST_MCP_HELPER").map(PathBuf::from) {
        return p.is_file().then_some(p);
    }
    let name = if cfg!(windows) {
        "helium-mcp.exe"
    } else {
        "helium-mcp"
    };
    lsp_resource_dirs(app)
        .into_iter()
        .map(|d| d.join("mcp").join(name))
        .find(|p| p.is_file())
}
fn mcp_status_of(app: &AppHandle, state: &AppState, error: Option<String>) -> Value {
    json!({
        "on": state.mcp.port().is_some(),
        "connected": state.mcp.connected(),
        "lastSeen": state.mcp.last_seen(),
        "helper": mcp_helper(app).map(|p| p.display().to_string()),
        "data": state.data_dir.display().to_string(),
        "error": error,
    })
}
/// Turns Assistants on or off: opens or closes the local door. The page says which areas are shared.
#[tauri::command]
async fn mcp_set(app: AppHandle, state: State<'_, AppState>, on: bool) -> Result<Value, String> {
    let door = state.mcp.clone();
    let asker = app.clone();
    let counter = app.clone();
    let error = off_the_pool(move || {
        if !on {
            door.stop();
            return Ok(None);
        }
        Ok(door
            .start(
                move |call, tool, args| {
                    let _ = asker.emit_to(
                        "main",
                        "mcp-call",
                        json!({ "call": call, "tool": tool, "args": args }),
                    );
                },
                || lock::enabled() && !lock::unlocked(),
                Arc::new(move |n: usize| {
                    let _ = counter.emit_to("main", "mcp-conn", json!({ "connected": n }));
                }),
            )
            .err())
    })
    .await?;
    Ok(mcp_status_of(&app, &state, error))
}
/// Where Assistants stands now (the MCP button and panel), without changing anything.
#[tauri::command]
fn mcp_status(app: AppHandle, state: State<'_, AppState>) -> Value {
    mcp_status_of(&app, &state, None)
}
/// The page's answer to one call from an assistant.
#[tauri::command]
fn mcp_answer(state: State<'_, AppState>, call: u64, ok: bool, result: Value, error: String) {
    state.mcp.answer(
        call,
        if ok {
            Ok(result)
        } else {
            Err(error.chars().take(300).collect())
        },
    );
}
/// Scripted tests only: calls still waiting for the page.
#[cfg(feature = "e2e")]
#[tauri::command]
fn test_mcp_waiting(state: State<'_, AppState>) -> usize {
    state.mcp.waiting()
}
/// Scripted tests only: starts helium-mcp as Claude would, sends it these lines and returns one
/// answer line for each line that has an id.
#[cfg(feature = "e2e")]
#[tauri::command]
async fn test_mcp_talk(
    app: AppHandle,
    state: State<'_, AppState>,
    lines: Vec<String>,
) -> Result<Vec<String>, String> {
    use std::io::{BufRead, Write};
    let helper = mcp_helper(&app).ok_or("no helium-mcp program (build mcp-helper first)")?;
    let dir = state.data_dir.clone();
    off_the_pool(move || {
        let mut child = std::process::Command::new(helper)
            .arg("--data")
            .arg(&dir)
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::null())
            .spawn()
            .map_err(e2s)?;
        let mut stdin = child.stdin.take().ok_or("no stdin")?;
        let mut out = std::io::BufReader::new(child.stdout.take().ok_or("no stdout")?);
        let mut got = Vec::new();
        for l in lines {
            writeln!(stdin, "{l}").map_err(e2s)?;
            if serde_json::from_str::<Value>(&l)
                .ok()
                .and_then(|v| v.get("id").cloned())
                .is_some()
            {
                let mut a = String::new();
                out.read_line(&mut a).map_err(e2s)?;
                got.push(a.trim().to_string());
            }
        }
        drop(stdin);
        let _ = child.kill();
        let _ = child.wait();
        Ok(got)
    })
    .await
}

// ---------------------------------------------------------------- scripted test runs only

/// Scripted tests only: the address another window shows.
#[cfg(feature = "e2e")]
#[tauri::command]
fn test_window_url(app: AppHandle, label: String) -> Option<String> {
    // a window, or a webview inside one (a tab)
    app.get_webview_window(&label)
        .and_then(|w| w.url().ok())
        .or_else(|| app.get_webview(&label).and_then(|w| w.url().ok()))
        .map(|u| u.to_string())
}

/// Scripted tests only: closes another window.
#[cfg(feature = "e2e")]
#[tauri::command]
fn test_window_close(app: AppHandle, label: String) {
    if let Some(w) = app.get_webview_window(&label) {
        let _ = w.destroy();
    }
}

/// Scripted tests only: runs a line of script in another window (to click a link in the reader).
#[cfg(feature = "e2e")]
#[tauri::command]
fn test_window_eval(app: AppHandle, label: String, js: String) -> Result<(), String> {
    // a window, or (2.8) a webview inside one, such as a Watch tab
    if let Some(w) = app.get_webview_window(&label) {
        return w.eval(&js).map_err(|e| e.to_string());
    }
    app.get_webview(&label)
        .ok_or("no such window")?
        .eval(&js)
        .map_err(|e| e.to_string())
}

/// Scripted tests only: an event the app would send the page itself (a pop-up needs a real click).
#[cfg(feature = "e2e")]
#[tauri::command]
fn test_emit(app: AppHandle, name: String, payload: Value) -> Result<(), String> {
    app.emit_to("main", &name, payload)
        .map_err(|e| e.to_string())
}

#[cfg(feature = "e2e")]
#[tauri::command(async)]
fn test_report(line: String) {
    println!("{line}");
}

#[cfg(feature = "e2e")]
#[tauri::command(async)]
fn test_exit(app: AppHandle, code: i32) {
    app.exit(code);
}

/// Scripted tests only: the names in a folder (recursively), with their sizes
#[cfg(feature = "e2e")]
#[tauri::command(async)]
fn test_dir_files(path: String) -> Vec<(String, u64)> {
    fn walk(base: &Path, d: &Path, out: &mut Vec<(String, u64)>) {
        for e in fs::read_dir(d).into_iter().flatten().flatten() {
            let p = e.path();
            if p.is_dir() {
                walk(base, &p, out);
            } else {
                let rel = p
                    .strip_prefix(base)
                    .unwrap_or(&p)
                    .to_string_lossy()
                    .replace('\\', "/");
                out.push((rel, e.metadata().map(|m| m.len()).unwrap_or(0)));
            }
        }
    }
    let mut out = Vec::new();
    walk(Path::new(&path), Path::new(&path), &mut out);
    out.sort();
    out
}
/// Scripted tests only: as if a file had been double-clicked in Explorer.
#[cfg(feature = "e2e")]
#[tauri::command(async)]
fn test_open_file(app: AppHandle, path: String) {
    files_opened(&app, std::iter::once(PathBuf::from(path)));
}
/// Scripted tests only: whether a file holds `needle` (None when it can't be read)
#[cfg(feature = "e2e")]
#[tauri::command(async)]
fn test_file_has(path: String, needle: String) -> Option<bool> {
    let b = fs::read(path).ok()?;
    Some(
        b.windows(needle.len().max(1))
            .any(|w| w == needle.as_bytes()),
    )
}

/// Scripted tests only: pretend VS Code or GitHub Desktop is not installed (devlinks.rs).
#[cfg(feature = "e2e")]
#[tauri::command]
fn test_devlinks_hide(vscode: bool, github: bool) {
    use std::sync::atomic::Ordering::Relaxed;
    devlinks::TEST_HIDE[0].store(vscode, Relaxed);
    devlinks::TEST_HIDE[1].store(github, Relaxed);
}

/// Scripted tests only: a file's bytes (for a test that hands the page a file it would pick)
#[cfg(feature = "e2e")]
#[tauri::command(async)]
fn test_read_bytes(path: String) -> Result<Response, String> {
    Ok(Response::new(fs::read(path).map_err(e2s)?))
}

/// Scripted tests only (2.9): processes, threads and open handles (file descriptors) of the app and
/// its direct child processes (the web view's), for the open/unload ×100 check (Linux).
#[cfg(feature = "e2e")]
#[tauri::command(async)]
fn test_proc_counts() -> serde_json::Value {
    let me = std::process::id();
    let mut pids = vec![me];
    if let Ok(rd) = fs::read_dir("/proc") {
        for e in rd.flatten() {
            if let Ok(pid) = e.file_name().to_string_lossy().parse::<u32>() {
                let ppid = fs::read_to_string(format!("/proc/{pid}/stat"))
                    .ok()
                    .and_then(|s| {
                        s.rsplit(')')
                            .next()?
                            .split_whitespace()
                            .nth(1)?
                            .parse::<u32>()
                            .ok()
                    });
                if ppid == Some(me) {
                    pids.push(pid);
                }
            }
        }
    }
    let threads: u64 = pids
        .iter()
        .filter_map(|p| fs::read_dir(format!("/proc/{p}/task")).ok())
        .map(|d| d.count() as u64)
        .sum();
    let fds: u64 = pids
        .iter()
        .filter_map(|p| fs::read_dir(format!("/proc/{p}/fd")).ok())
        .map(|d| d.count() as u64)
        .sum();
    serde_json::json!({ "procs": pids.len(), "threads": threads, "fds": fds })
}

/// Scripted tests only (2.9 spike 2): closes the Watch keeper webview, to see what sleeping tabs
/// lose without it.
#[cfg(all(feature = "e2e", feature = "watch"))]
#[tauri::command(async)]
fn test_watch_drop_keeper(app: AppHandle) {
    if let Some(k) = app.get_webview(watch::KEEPER_LABEL) {
        let _ = k.close();
    }
}

/// Scripted tests only (2.9): OS notification payloads as sent, and clearing that list.
#[cfg(feature = "e2e")]
#[tauri::command]
fn test_notify_log() -> Vec<serde_json::Value> {
    NOTIFY_LOG
        .lock()
        .map(|l| {
            l.iter()
                .map(|(t, b)| serde_json::json!({ "title": t, "body": b }))
                .collect()
        })
        .unwrap_or_default()
}
#[cfg(feature = "e2e")]
#[tauri::command]
fn test_notify_log_clear() {
    if let Ok(mut l) = NOTIFY_LOG.lock() {
        l.clear();
    }
}
/// Scripted tests only (2.9): what pressing the Private hotkey does.
#[cfg(feature = "e2e")]
#[tauri::command]
fn test_privacy_hotkey(app: AppHandle) {
    privacy_on_now(&app);
}
/// Scripted tests only (2.9): forgets the workspace key as locking does, without reloading the
/// page that runs the test.
#[cfg(feature = "e2e")]
#[tauri::command]
fn test_lock_forget() {
    lock::lock_now();
}
/// Scripted tests only (2.9): a window's native title.
#[cfg(feature = "e2e")]
#[tauri::command]
fn test_window_title(app: AppHandle, label: String) -> Option<String> {
    app.get_webview_window(&label).and_then(|w| w.title().ok())
}

/// Memory used by the app and its web view processes (Linux, in MB)
#[cfg(feature = "e2e")]
#[tauri::command(async)]
fn test_mem() -> f64 {
    fn rss(pid: u32) -> u64 {
        fs::read_to_string(format!("/proc/{pid}/smaps_rollup"))
            .ok()
            .map(|s| {
                s.lines()
                    .filter(|l| l.starts_with("Private_Clean:") || l.starts_with("Private_Dirty:"))
                    .filter_map(|l| l.split_whitespace().nth(1)?.parse::<u64>().ok())
                    .sum()
            })
            .unwrap_or(0)
    }
    let me = std::process::id();
    let mut total = rss(me);
    if let Ok(rd) = fs::read_dir("/proc") {
        for e in rd.flatten() {
            if let Ok(pid) = e.file_name().to_string_lossy().parse::<u32>() {
                let ppid = fs::read_to_string(format!("/proc/{pid}/stat"))
                    .ok()
                    .and_then(|s| {
                        s.rsplit(')')
                            .next()?
                            .split_whitespace()
                            .nth(1)?
                            .parse::<u32>()
                            .ok()
                    });
                if ppid == Some(me) {
                    total += rss(pid);
                }
            }
        }
    }
    total as f64 / 1024.0
}
