//! Updates (3.2.0, decision 047): looks for a new version on GitHub, downloads it, checks it and
//! puts it in place of this one. Nothing here runs unless the page asks: the page looks by itself
//! only when the person has said it may (web/src/73-updates.js).
//!
//! What is trusted: a download is used only if it carries a signature made with the owner's key
//! for exactly the version announced (`requireSignedVersion` in tauri.conf.json). The public half
//! of that key is in tauri.conf.json; the private half is only in the release build's secrets.
//! `latest.json` itself is not signed, so nothing in it is believed beyond that: its text is shown
//! as plain text, and its addresses must be in this project's releases.
//!
//! A downloaded update waits in `updates/` in the data folder, not in memory, and is checked again
//! when it is installed.
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant, SystemTime};
use tauri::{AppHandle, Emitter};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Where every download has to come from.
const RELEASES: &str = "https://github.com/Helium-U-Studio/Helium-Workspace/releases/download/";
/// The page a person is sent to when this copy cannot replace itself.
pub const PAGE: &str = "https://github.com/Helium-U-Studio/Helium-Workspace/releases/latest";
const FOLDER: &str = "updates";
const DOWNLOADED: &str = "update.bin";
/// Written just before an update goes in, read by the next start: what was meant to happen.
const MARKER: &str = "update-started.json";
/// Far above any Helium download (the largest is under 200 MB), so a wrong answer cannot fill the disk.
const MAX_BYTES: u64 = 600 * 1024 * 1024;
const MAX_NOTES: usize = 6000;
const CHECK_TIMEOUT: Duration = Duration::from_secs(20);
/// A download may take as long as it needs, but not stand still for longer than this.
const STALL_TIMEOUT: Duration = Duration::from_secs(60);
const TELL_EVERY: Duration = Duration::from_millis(150);

#[derive(Default)]
pub struct Updates {
    /// the version the last check found
    found: Mutex<Option<Update>>,
    /// the version whose checked download is waiting in the folder
    ready: Mutex<Option<Update>>,
    /// stops the download that is running, if one is
    stop: Mutex<Option<Box<dyn Fn() + Send>>>,
    busy: AtomicBool,
}

/// These locks only guard a swap of a value, so one left by a panic is still good to use.
fn held<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Whether this copy of Helium can put a new version in its own place, and if not, why not.
///
/// * Windows: only a copy the setup installed. A copy run from a folder would get a second,
///   installed Helium beside it and stay old itself.
/// * Mac: not from inside the .dmg, nor from the read-only place macOS runs a downloaded app from.
/// * Linux: the AppImage. A .deb belongs to the package system, which asks for a password.
fn why_not(os: &str, exe: &Path, has_uninstaller: bool, appimage: bool) -> Option<&'static str> {
    match os {
        "windows" if !has_uninstaller => Some("This copy of Helium runs from a folder, so it cannot replace itself. Download the setup once and open Helium from the Start menu after that. Your data stays."),
        "macos" => {
            let p = exe.to_string_lossy();
            (p.starts_with("/Volumes/") || p.contains("/AppTranslocation/")).then_some("Move Helium Workspace into Applications first, then open it from there.")
        }
        "linux" if !appimage => Some("This copy came from a package (.deb). Download the new package and install it over this one. Your data stays."),
        _ => None,
    }
}

fn why_not_here() -> Option<&'static str> {
    #[cfg(feature = "e2e")]
    if std::env::var_os("CAL_TEST_UPDATE_EXE").is_some() {
        return None;
    }
    let exe = std::env::current_exe().unwrap_or_default();
    let uninstaller = exe
        .parent()
        .is_some_and(|d| d.join("uninstall.exe").is_file());
    let appimage = std::env::var_os("APPIMAGE").is_some_and(|p| Path::new(&p).is_file());
    why_not(std::env::consts::OS, &exe, uninstaller, appimage)
}

/// In words for a person; the detail goes to the log.
fn say(e: tauri_plugin_updater::Error) -> String {
    use tauri_plugin_updater::Error as E;
    eprintln!("updates: {e}");
    match e {
        E::Reqwest(ref r) if r.is_decode() => {
            "GitHub's answer could not be read. Try again later.".into()
        }
        E::Reqwest(ref r) if r.is_connect() || r.is_timeout() => "offline".into(),
        E::Reqwest(_) => "The connection to GitHub was lost. Try again.".into(),
        E::ReleaseNotFound | E::Serialization(_) | E::Network(_) => {
            "The update could not be read from GitHub. Try again later.".into()
        }
        E::TargetNotFound(_) | E::TargetsNotFound(_) => {
            "The new version has no download for this computer yet.".into()
        }
        E::Minisign(_)
        | E::Base64(_)
        | E::SignatureUtf8(_)
        | E::SignedVersionMismatch { .. }
        | E::MissingSignedVersion => {
            "The download is not signed by Helium U Studios, so it was not installed.".into()
        }
        E::PreviousAppNotRestored(at) => {
            format!(
                "The update did not go in. Your Helium was kept here: {}",
                at.display()
            )
        }
        _ => "The update could not be installed. Helium is as it was.".into(),
    }
}

fn from_us(url: &str) -> bool {
    #[cfg(feature = "e2e")]
    if let Ok(base) = std::env::var("CAL_TEST_UPDATE_URL") {
        return url.starts_with(base.trim_end_matches("latest.json"));
    }
    url.starts_with(RELEASES) && !url.contains("..")
}

/// `leaving` is what Helium does before it closes; on Windows the updater closes it itself.
fn updater(
    app: &AppHandle,
    leaving: impl Fn() + Send + Sync + 'static,
) -> Result<tauri_plugin_updater::Updater, String> {
    // chosen here so that it is the same TLS library as the rest of Helium; already set is fine
    let _ = rustls::crypto::aws_lc_rs::default_provider().install_default();
    let b = app
        .updater_builder()
        .timeout(CHECK_TIMEOUT)
        .on_before_exit(leaving);
    #[cfg(not(feature = "e2e"))]
    let b = b.configure_client(|c| c.https_only(true).read_timeout(STALL_TIMEOUT));
    #[cfg(feature = "e2e")]
    let b = {
        let mut b = b.configure_client(|c| c.read_timeout(STALL_TIMEOUT));
        if let Some(u) = std::env::var("CAL_TEST_UPDATE_URL")
            .ok()
            .and_then(|u| u.parse().ok())
        {
            b = b.endpoints(vec![u]).map_err(say)?;
        }
        if let Ok(k) = std::env::var("CAL_TEST_UPDATE_PUBKEY") {
            b = b.pubkey(k);
        }
        if let Ok(p) = std::env::var("CAL_TEST_UPDATE_EXE") {
            b = b.executable_path(p);
        }
        b
    };
    b.build().map_err(say)
}

/// What the page shows before anyone asks: this version, and whether it can update itself.
pub fn about(app: &AppHandle) -> Value {
    json!({ "version": app.package_info().version.to_string(), "whyNot": why_not_here(), "page": PAGE })
}

/// Looks for a newer version. `null` when this one is the newest. Needs the internet.
pub async fn check(
    app: &AppHandle,
    state: &Updates,
    leaving: impl Fn() + Send + Sync + 'static,
) -> Result<Option<Value>, String> {
    let found = updater(app, leaving)?.check().await.map_err(say)?;
    let Some(mut u) = found else {
        *held(&state.found) = None;
        return Ok(None);
    };
    if !from_us(u.download_url.as_str()) {
        eprintln!("updates: refused the address {}", u.download_url);
        return Err("The update could not be read from GitHub. Try again later.".into());
    }
    u.timeout = None; // the check's own limit is not for a long download
    let notes: String = u
        .body
        .as_deref()
        .unwrap_or("")
        .chars()
        .take(MAX_NOTES)
        .collect();
    let ready = held(&state.ready)
        .as_ref()
        .is_some_and(|r| r.version == u.version);
    let about = json!({ "version": u.version, "notes": notes, "ready": ready });
    *held(&state.found) = Some(u);
    Ok(Some(about))
}

/// Downloads the version `check` found and keeps it once its signature is right. Tells the page
/// how far it is with `update-progress` events `{ got, total }`.
pub async fn download(app: &AppHandle, state: &Updates, data: &Path) -> Result<(), String> {
    let Some(update) = held(&state.found).clone() else {
        return Err("Check for updates first.".into());
    };
    if state.busy.swap(true, Ordering::SeqCst) {
        return Err("The update is already downloading.".into());
    }
    let result = fetch(app, state, &update).await;
    *held(&state.stop) = None;
    state.busy.store(false, Ordering::SeqCst);
    let bytes = result?;
    let folder = data.join(FOLDER);
    let path = folder.join(DOWNLOADED);
    let part = folder.join("update.part");
    std::fs::create_dir_all(&folder)
        .and_then(|()| std::fs::write(&part, &bytes))
        .and_then(|()| std::fs::rename(&part, &path))
        .map_err(|e| {
            let _ = std::fs::remove_file(&part);
            format!("The update could not be saved: {e}")
        })?;
    *held(&state.ready) = Some(update);
    Ok(())
}

async fn fetch(app: &AppHandle, state: &Updates, update: &Update) -> Result<Vec<u8>, String> {
    let too_big = Arc::new(AtomicBool::new(false));
    let (tell, big, got, update) = (
        app.clone(),
        too_big.clone(),
        AtomicU64::new(0),
        update.clone(),
    );
    let (go, wait) = std::sync::mpsc::channel::<Box<dyn Fn() + Send>>();
    let task = tauri::async_runtime::spawn(async move {
        let stop = wait.recv().ok();
        let mut last: Option<Instant> = None;
        update
            .download(
                move |n, total| {
                    let now = got.fetch_add(n as u64, Ordering::Relaxed) + n as u64;
                    if now > MAX_BYTES || total.is_some_and(|t| t > MAX_BYTES) {
                        big.store(true, Ordering::SeqCst);
                        if let Some(stop) = &stop {
                            stop();
                        }
                        return;
                    }
                    if last.is_none_or(|t| t.elapsed() >= TELL_EVERY) || Some(now) == total {
                        last = Some(Instant::now());
                        let _ = tell.emit("update-progress", json!({ "got": now, "total": total }));
                    }
                },
                || {},
            )
            .await
    });
    let (inner, outer) = (task.inner().abort_handle(), task.inner().abort_handle());
    let _ = go.send(Box::new(move || inner.abort()));
    *held(&state.stop) = Some(Box::new(move || outer.abort()));
    match task.await {
        Ok(Ok(bytes)) => Ok(bytes),
        Ok(Err(e)) => Err(say(e)),
        Err(_) if too_big.load(Ordering::SeqCst) => {
            Err("The download was far larger than Helium, so it was stopped.".into())
        }
        Err(_) => Err("stopped".into()),
    }
}

/// Stops a download. Nothing happens when none is running.
pub fn cancel(state: &Updates) {
    if let Some(stop) = held(&state.stop).take() {
        stop();
    }
}

/// Puts the downloaded version in place. The page has saved everything first; a safety copy of the
/// data is made here, and without one nothing is installed. On Windows this does not return: the
/// setup takes over and opens Helium again. Elsewhere the caller restarts Helium.
pub fn install(app: &AppHandle, state: &Updates, data: &Path) -> Result<(), String> {
    let Some(update) = held(&state.ready).clone() else {
        return Err("Download the update first.".into());
    };
    let path = data.join(FOLDER).join(DOWNLOADED);
    let bytes = std::fs::read(&path).map_err(|_| {
        *held(&state.ready) = None;
        "The downloaded update is gone. Download it again.".to_string()
    })?;
    crate::backup::create(data, crate::backup::Kind::Safety, SystemTime::now()).map_err(|e| {
        format!("Nothing was installed, because a backup could not be made first. {e}")
    })?;
    let marker = data.join(MARKER);
    let from = app.package_info().version.to_string();
    std::fs::write(
        &marker,
        json!({ "from": from, "to": update.version }).to_string(),
    )
    .map_err(|e| format!("The update could not start: {e}"))?;
    if let Err(e) = update.install(&bytes) {
        let _ = std::fs::remove_file(&marker);
        *held(&state.ready) = None; // a file that is refused once is downloaded again, not retried
        let _ = std::fs::remove_file(&path);
        return Err(say(e));
    }
    Ok(())
}

/// Whether the last run of Helium closed to be updated, so this one shows its window even when the
/// one before had been started hidden with the computer.
pub fn was_started(data: &Path) -> bool {
    data.join(MARKER).is_file()
}

/// Once, after an update: `{ from, to, ok }`. Also clears the downloaded file.
pub fn finished(data: &Path, version: &str) -> Option<Value> {
    let marker = data.join(MARKER);
    let text = std::fs::read_to_string(&marker).ok();
    let _ = std::fs::remove_file(&marker);
    let _ = std::fs::remove_dir_all(data.join(FOLDER));
    let v: Value = serde_json::from_str(&text?).ok()?;
    let (from, to) = (v["from"].as_str()?, v["to"].as_str()?);
    Some(json!({ "from": from, "to": to, "ok": to == version }))
}

#[allow(dead_code)] // for tests and diagnostics
pub fn waiting(data: &Path) -> Option<PathBuf> {
    Some(data.join(FOLDER).join(DOWNLOADED)).filter(|p| p.is_file())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("helium-updates-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn only_a_copy_that_can_replace_itself_says_so() {
        let e = Path::new("C:/x/Helium Workspace.exe");
        assert!(why_not("windows", e, true, false).is_none());
        assert!(why_not("windows", e, false, false).is_some());
        let mac = |p: &str| why_not("macos", Path::new(p), false, false).is_none();
        assert!(mac(
            "/Applications/Helium Workspace.app/Contents/MacOS/Helium Workspace"
        ));
        assert!(!mac(
            "/Volumes/Helium Workspace/Helium Workspace.app/Contents/MacOS/Helium Workspace"
        ));
        assert!(!mac("/private/var/folders/a/T/AppTranslocation/1/d/Helium Workspace.app/Contents/MacOS/Helium Workspace"));
        assert!(why_not("linux", e, false, true).is_none());
        assert!(why_not("linux", e, false, false).is_some());
    }

    #[test]
    fn downloads_come_from_this_projects_releases_only() {
        assert!(from_us(
            "https://github.com/Helium-U-Studio/Helium-Workspace/releases/download/v3.3.0/a.zip"
        ));
        for bad in [
            "http://github.com/Helium-U-Studio/Helium-Workspace/releases/download/v3.3.0/a.zip",
            "https://github.com/someone/Helium-Workspace/releases/download/v3.3.0/a.zip",
            "https://github.com.evil.example/Helium-U-Studio/Helium-Workspace/releases/download/a.zip",
            "https://github.com/Helium-U-Studio/Helium-Workspace/releases/download/../../../../x/a.zip",
        ] {
            assert!(!from_us(bad), "{bad}");
        }
    }

    #[test]
    fn the_next_start_learns_once_what_happened() {
        let d = folder("finished");
        assert!(finished(&d, "3.3.0").is_none());
        std::fs::create_dir_all(d.join(FOLDER)).unwrap();
        std::fs::write(d.join(FOLDER).join(DOWNLOADED), b"x").unwrap();
        std::fs::write(d.join(MARKER), r#"{"from":"3.2.0","to":"3.3.0"}"#).unwrap();
        assert!(was_started(&d) && waiting(&d).is_some());
        assert_eq!(finished(&d, "3.3.0").unwrap()["ok"], true);
        assert!(!was_started(&d) && waiting(&d).is_none());
        assert!(finished(&d, "3.3.0").is_none());
        // the old version came back: it did not go in
        std::fs::write(d.join(MARKER), r#"{"from":"3.2.0","to":"3.3.0"}"#).unwrap();
        assert_eq!(finished(&d, "3.2.0").unwrap()["ok"], false);
        // a damaged note is dropped, not a reason to stop
        std::fs::write(d.join(MARKER), "{").unwrap();
        assert!(finished(&d, "3.2.0").is_none() && !was_started(&d));
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn what_goes_wrong_is_said_in_plain_words() {
        use tauri_plugin_updater::Error as E;
        assert!(say(E::MissingSignedVersion).contains("not signed"));
        assert!(say(E::SignedVersionMismatch {
            signed: "1.0.0".into(),
            announced: "9.0.0".into()
        })
        .contains("not signed"));
        assert!(say(E::TargetNotFound("x".into())).contains("no download"));
        assert!(say(E::PackageInstallFailed).contains("as it was"));
    }
}
