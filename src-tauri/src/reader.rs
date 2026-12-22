//! "View in Library": web pages shown in the app's own reader window instead of the browser.
//!
//! One window, label "reader". It shows the real site, and every link followed inside it stays in
//! it (pages that try to open a new window open in the reader instead). It is given no
//! capabilities, so pages in it cannot call any of the app's commands. Only http and https pages
//! load; downloads of PDF, EPUB and text files go into the Library, anything else into the
//! user's Downloads folder. Back and Forward: Alt + Left / Right (Cmd + [ / ] on a Mac), and the
//! window's menu on Windows and Linux.

use serde_json::json;
use std::path::PathBuf;
use tauri::{AppHandle, Emitter, Manager, Url, WebviewUrl, WebviewWindowBuilder};

pub const LABEL: &str = "reader";
const SIZE: (f64, f64) = (1100.0, 820.0);
const LIBRARY_KINDS: [&str; 3] = ["pdf", "epub", "txt"];

/// Plain page script, run in every page the reader shows (it has no access to the app): back and
/// forward keys, and new-window links kept in the reader.
const KEYS: &str = r#"document.addEventListener('keydown', function (e) {
  var back = (e.altKey && e.key === 'ArrowLeft') || ((e.metaKey || e.ctrlKey) && e.key === '[');
  var fwd = (e.altKey && e.key === 'ArrowRight') || ((e.metaKey || e.ctrlKey) && e.key === ']');
  if (back) { history.back(); e.preventDefault(); } else if (fwd) { history.forward(); e.preventDefault(); }
}, true);
// links meant for a new window, and window.open, stay in the reader
document.addEventListener('click', function (e) {
  var a = e.target && e.target.closest && e.target.closest('a[target]');
  if (a && a.target !== '_self' && a.href) a.target = '_self';
}, true);
window.open = function (u) { if (u) location.href = new URL(String(u), location.href).href; return window; };"#;

/// Only ordinary web pages: http or https with a host.
pub fn allowed(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https") && url.host_str().is_some_and(|h| !h.is_empty())
}

fn downloads_folder() -> PathBuf {
    std::env::temp_dir().join("HeliumReader")
}

/// Opens the reader at `url`, or moves the open reader there.
pub fn open(
    app: &AppHandle,
    url: &str,
    data_dir: PathBuf,
    browser_args: &'static str,
) -> Result<(), String> {
    open_in(app, LABEL, "Helium Reader", url, data_dir, browser_args)
}

/// The label of a web app's window: `web-` and the app's id, which must be 1 to 24 lowercase
/// letters and digits (the page makes them), so it can never name the main or reader window.
pub fn web_app_label(id: &str) -> Option<String> {
    let ok = !id.is_empty()
        && id.len() <= 24
        && id
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit());
    ok.then(|| format!("web-{id}"))
}

/// Opens one of the user's web apps (2.7) in its own window: the same rules as the reader (no
/// capabilities, http and https only, new windows kept inside), titled with the app's name.
/// Sign-ins persist because every window shares the app's one browser profile.
pub fn open_web_app(
    app: &AppHandle,
    id: &str,
    name: &str,
    url: &str,
    data_dir: PathBuf,
    browser_args: &'static str,
) -> Result<(), String> {
    let label = web_app_label(id).ok_or("That web app has a bad id.")?;
    let name: String = name.chars().filter(|c| !c.is_control()).take(60).collect();
    let name = if name.trim().is_empty() {
        "Web app".to_string()
    } else {
        name.trim().to_string()
    };
    open_in(app, &label, &name, url, data_dir, browser_args)
}

fn open_in(
    app: &AppHandle,
    label: &str,
    window_name: &str,
    url: &str,
    data_dir: PathBuf,
    browser_args: &'static str,
) -> Result<(), String> {
    let url = Url::parse(url.trim()).map_err(|_| "That is not a web address.".to_string())?;
    if !allowed(&url) {
        return Err("Only web pages (http and https) open in the reader.".into());
    }
    if let Some(w) = app.get_webview_window(label) {
        w.navigate(url).map_err(|e| e.to_string())?;
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        return Ok(());
    }
    let handle = app.clone();
    let for_new = app.clone();
    let new_label = label.to_string();
    let suffix = window_name.to_string();
    let builder = WebviewWindowBuilder::new(app, label, WebviewUrl::External(url))
        .title(window_name)
        .inner_size(SIZE.0, SIZE.1)
        .min_inner_size(480.0, 360.0)
        .initialization_script(KEYS)
        .on_navigation(allowed)
        // a page that opens a new window: show it in the reader instead
        .on_new_window(move |u, _| {
            if allowed(&u) {
                if let Some(w) = for_new.get_webview_window(&new_label) {
                    let _ = w.navigate(u);
                }
            }
            tauri::webview::NewWindowResponse::Deny
        })
        .on_document_title_changed(move |w, title| {
            let t: String = title
                .chars()
                .filter(|c| !c.is_control())
                .take(120)
                .collect();
            let _ = w.set_title(&if t.trim().is_empty() {
                suffix.clone()
            } else {
                format!("{t} — {suffix}")
            });
        })
        .on_download(move |_wv, ev| match ev {
            tauri::webview::DownloadEvent::Requested { url, destination } => {
                let name = url
                    .path_segments()
                    .and_then(|mut s| s.next_back().map(str::to_string))
                    .filter(|n| !n.is_empty())
                    .unwrap_or_else(|| "download".into());
                let clean: String = name
                    .chars()
                    .map(|c| {
                        if c.is_alphanumeric() || "._- ".contains(c) {
                            c
                        } else {
                            '_'
                        }
                    })
                    .take(120)
                    .collect();
                let dir = downloads_folder();
                let _ = std::fs::create_dir_all(&dir);
                *destination = dir.join(clean);
                true
            }
            tauri::webview::DownloadEvent::Finished { path, success, .. } => {
                if let (true, Some(p)) = (success, path) {
                    finish_download(&handle, &data_dir, p);
                }
                true
            }
            _ => true,
        });
    #[cfg(target_os = "windows")]
    let builder = builder.additional_browser_args(browser_args);
    #[cfg(not(target_os = "windows"))]
    let _ = browser_args;
    #[cfg(not(target_os = "macos"))]
    let builder = builder.menu(menu(app).map_err(|e| e.to_string())?);
    let w = builder
        .build()
        .map_err(|e| format!("The reader could not open ({e})."))?;
    #[cfg(not(target_os = "macos"))]
    w.on_menu_event(|win, ev| {
        // the window whose menu was used (the reader or a web app)
        let Some(w) = win.app_handle().get_webview_window(win.label()) else {
            return;
        };
        let id = ev.id().as_ref();
        match id {
            "reader-back" => {
                let _ = w.eval("history.back()");
            }
            "reader-forward" => {
                let _ = w.eval("history.forward()");
            }
            "reader-reload" => {
                let _ = w.eval("location.reload()");
            }
            "reader-browser" => {
                if let Ok(u) = w.url() {
                    use tauri_plugin_opener::OpenerExt;
                    let _ = w.app_handle().opener().open_url(u.as_str(), None::<&str>);
                }
            }
            "reader-close" => {
                let _ = w.close();
            }
            _ => {}
        }
    });
    let _ = w;
    Ok(())
}

#[cfg(not(target_os = "macos"))]
fn menu(app: &AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{Menu, MenuItem};
    Menu::with_items(
        app,
        &[
            &MenuItem::with_id(app, "reader-back", "‹ Back", true, Some("Alt+Left"))?,
            &MenuItem::with_id(app, "reader-forward", "Forward ›", true, Some("Alt+Right"))?,
            &MenuItem::with_id(app, "reader-reload", "Reload", true, Some("F5"))?,
            &MenuItem::with_id(app, "reader-browser", "Open in browser", true, None::<&str>)?,
            &MenuItem::with_id(app, "reader-close", "Close", true, None::<&str>)?,
        ],
    )
}

/// A finished download: papers and books into the Library, anything else into Downloads.
fn finish_download(app: &AppHandle, data_dir: &std::path::Path, path: PathBuf) {
    let ext = path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    if LIBRARY_KINDS.contains(&ext.as_str()) {
        match crate::library::import(data_dir, vec![path.clone()]) {
            Ok(v) => {
                let _ = app.emit_to("main", "reader-saved", json!({ "library": v["items"] }));
            }
            Err(e) => {
                let _ = app.emit_to("main", "reader-saved", json!({ "error": e }));
            }
        }
        let _ = std::fs::remove_file(&path);
        return;
    }
    let to = app
        .path()
        .download_dir()
        .unwrap_or_else(|_| downloads_folder());
    let name = path.file_name().map(|n| n.to_owned()).unwrap_or_default();
    let target = to.join(&name);
    let moved =
        std::fs::rename(&path, &target).or_else(|_| std::fs::copy(&path, &target).map(|_| ()));
    let _ = std::fs::remove_file(&path);
    let _ = app.emit_to(
        "main",
        "reader-saved",
        json!({ "downloads": name.to_string_lossy(), "ok": moved.is_ok() }),
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn web_app_labels_are_safe() {
        assert_eq!(web_app_label("ntu1").as_deref(), Some("web-ntu1"));
        for bad in [
            "",
            "main",
            "../x",
            "Main",
            "a b",
            "reader!",
            "abcdefghijklmnopqrstuvwxy",
        ] {
            assert!(bad == "main" || web_app_label(bad).is_none(), "{bad}");
        }
        // even an id that spells a real window gets the web- prefix
        assert_eq!(web_app_label("main").as_deref(), Some("web-main"));
    }

    #[test]
    fn only_web_pages_open() {
        let ok = |s: &str| allowed(&Url::parse(s).expect("url"));
        assert!(ok("https://europepmc.org/article/MED/1"));
        assert!(ok("http://example.org/"));
        assert!(!ok("file:///C:/Windows/system.ini"));
        assert!(!ok("javascript:alert(1)"));
        assert!(!ok("data:text/html,hi"));
    }
}
