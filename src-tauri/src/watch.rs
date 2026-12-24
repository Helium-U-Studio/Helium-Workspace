//! 2.8 Watch: tabs of sites the user added, each a real browser view (a child webview) inside the
//! main window. Needs internet; nothing here runs until a Watch tab is opened.
//! Design: decisions 025 and 030.
//!
//! Safety, the same rules as the reader window (reader.rs):
//! - A Watch tab's pages get no capability, so Tauri refuses every app command they might try
//!   (remote origins never reach custom commands without a `remote` capability; there is none).
//! - Only https pages load. A page that opens a new window loads in the same tab instead.
//!   A file it wants to save goes into the Library or Downloads folder (savefile.rs, 3.5.0).
//! - Watch keeps its own browsing profile (`<data>/watch-profile`): cookies and sign-ins live
//!   there and nowhere else, and "Clear Watch browsing data" deletes it.
//!
//! The page script below can send the app a fixed set of signals, by starting a navigation to an
//! address on a reserved, unresolvable host that `on_navigation` refuses: the keys T, Escape and
//! F11 (Stage mode), Ctrl+Tab and Ctrl+Shift+Tab (next and previous site, 2.9), and whether the
//! page is playing sound (2.9, outside Windows, which reports that itself). A page could fake them,
//! and all it could do is toggle Stage mode, switch site, or keep itself from auto-sleeping.
//!
//! 2.9 unload: a tab can be put to sleep (`unload`): its current address is read, its webview is
//! destroyed (sound stops, its renderer can end) and the page keeps the address to wake it at. A
//! hidden "keeper" webview on Watch's profile keeps the browser process, and with it session-only
//! sign-ins, alive while every tab sleeps.
//!
//! 3.3.1: on screen this section is called Internet; the code keeps the name Watch (its labels, its
//! profile folder and the saved data are all named so). Each tab has an address bar (`go`, `step`,
//! `watch-page` events). A pop-up no longer replaces the page it came from: see `on_new_window`.
//!
//! Threading: every function here is called from an async command (creating a webview from a
//! synchronous command deadlocks on Windows, wry#583). Webviews are owned by Tauri and found by
//! label; this module keeps no handles of its own, so closing a tab is the only thing that ends it.

use serde::Deserialize;
use serde_json::json;
use std::{
    fs,
    path::{Path, PathBuf},
};
use tauri::{
    webview::{DownloadEvent, NewWindowResponse, PageLoadEvent, WebviewBuilder},
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Rect, Runtime, Url, WebviewUrl,
};

/// Where Watch's browsing profile lives, inside the data folder.
pub const PROFILE_DIR: &str = "watch-profile";
/// Tabs open at once, whatever the page asks for (the page's own cap is lower; see docs §5).
pub const MAX_OPEN: usize = 12;
/// The reserved host the page script signals through. `.invalid` never resolves (RFC 2606).
const SIGNAL_HOST: &str = "helium-watch.invalid";
const SIGNAL_KEYS: [&str; 7] = [
    "t",
    "escape",
    "f11",
    "ctrltab",
    "ctrlshifttab",
    "audio-on",
    "audio-off",
];
/// The hidden webview that keeps Watch's browser process alive while every tab sleeps. Its label
/// does not start with `watch-`, so it is never counted as a tab and the page can never name it.
pub const KEEPER_LABEL: &str = "watchkeep";
/// Folder depth walked when measuring the profile before deleting it.
const SIZE_DEPTH: usize = 12;

/// Run in every page of a tab (it has no access to the app). It passes T (outside text boxes), Esc,
/// F11 and Ctrl+Tab to the app, says when the page is heard, and hands over the links a person
/// clicks that ask for a new window, so they can open in a new tab.
///
/// On Windows this also runs inside every frame of the page (wry always adds scripts to frames
/// there), and a frame is not covered by `on_navigation`. Up to 3.3.0 a player in a frame therefore
/// left its own page for the reserved address as soon as it made a sound, and showed "can't reach
/// this page, IP address could not be found". So only the top page may signal: a frame hands its
/// keys to it with `postMessage`, and never navigates.
///
/// Pop-ups (`window.open`, and links in frames) are not touched here: they reach `on_new_window`.
const PAGE_SCRIPT: &str = r#"(function () {
  var host = 'https://helium-watch.invalid/key/';
  var top = window === window.top;
  var KEYS = ['t', 'escape', 'f11', 'ctrltab', 'ctrlshifttab'];
  function signal(what) {
    if (top) { try { location.assign(host + what); } catch (err) { /* refused, as it should be */ } }
    else { try { window.top.postMessage({ heliumKey: what }, '*'); } catch (err) { /* the frame is shut off */ } }
  }
  if (top) window.addEventListener('message', function (e) {
    var k = e.data && e.data.heliumKey;
    if (typeof k === 'string' && KEYS.indexOf(k) >= 0) signal(k);
  });
  document.addEventListener('keydown', function (e) {
    var t = e.target, typing = t && (t.isContentEditable || t.editContext || /^(input|textarea|select)$/i.test(t.tagName || ''));
    var k = e.key === 'Tab' && e.ctrlKey && !e.altKey && !e.metaKey ? (e.shiftKey ? 'ctrlshifttab' : 'ctrltab')
      : e.key === 'Escape' ? 'escape' : e.key === 'F11' ? 'f11' : (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 't' || e.key === 'T')) ? 't' : '';
    if (!k) return;
    if (k === 'ctrltab' || k === 'ctrlshifttab') { e.preventDefault(); e.stopPropagation(); }
    if (k === 'escape' && document.fullscreenElement) return; // the page's own fullscreen goes first
    signal(k);
    if (k !== 'escape') e.preventDefault();
  }, true);
  if (!top) return;
  // a link you click that asks for a new window opens in a new tab. An empty link laid over the
  // page (an advert's trick) is left to the pop-up rules.
  function link(e) {
    if (!e.isTrusted || e.defaultPrevented) return;
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a || !/^https?:$/.test(a.protocol)) return;
    var wants = e.button === 1 || e.ctrlKey || e.metaKey || (a.target && !/^_(self|parent|top)$/i.test(a.target));
    if (!wants || !(a.textContent.trim() || a.querySelector('img,svg,picture,video'))) return;
    e.preventDefault();
    try { location.assign('https://helium-watch.invalid/open?' + encodeURIComponent(a.href)); } catch (err) { /* refused, as it should be */ }
  }
  window.addEventListener('click', link);
  window.addEventListener('auxclick', function (e) { if (e.button === 1) link(e); });
  var loud = false, timer = 0;
  function check() {
    timer = 0;
    var now = false;
    document.querySelectorAll('video,audio').forEach(function (m) { if (!m.paused && !m.ended && !m.muted && m.volume > 0) now = true; });
    if (now === loud) return;
    loud = now;
    signal(now ? 'audio-on' : 'audio-off');
  }
  ['playing', 'pause', 'ended', 'emptied', 'volumechange'].forEach(function (n) {
    document.addEventListener(n, function () { if (!timer) timer = setTimeout(check, 250); }, true);
  });
})();"#;

/// A fixed script, never page text: mutes or unmutes every video and sound on the page (outside
/// Windows, where WebView2 mutes the whole page instead).
#[cfg_attr(target_os = "windows", allow(dead_code))]
fn mute_script(on: bool) -> String {
    format!("document.querySelectorAll('video,audio').forEach(function (m) {{ try {{ m.muted = {on}; }} catch (e) {{}} }});")
}

/// Where a tab sits, in the main window's logical pixels (the page's CSS pixels).
#[derive(Debug, Clone, Copy, Deserialize, PartialEq)]
pub struct Bounds {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

impl Bounds {
    /// Finite, inside a sane range, at least 1 by 1: what the page sends is not trusted.
    fn clean(self) -> Option<Bounds> {
        let ok = |v: f64, lo: f64, hi: f64| v.is_finite() && v >= lo && v <= hi;
        (ok(self.x, -1.0, 20000.0)
            && ok(self.y, -1.0, 20000.0)
            && ok(self.w, 1.0, 20000.0)
            && ok(self.h, 1.0, 20000.0))
        .then_some(self)
    }
    fn rect(self) -> Rect {
        Rect {
            position: LogicalPosition::new(self.x, self.y).into(),
            size: LogicalSize::new(self.w, self.h).into(),
        }
    }
}

/// The label of a Watch tab: `watch-` and the site's id, 1 to 24 lowercase letters and digits
/// (the page makes ids), so it can never name another window or webview.
pub fn label(id: &str) -> Option<String> {
    let ok = !id.is_empty()
        && id.len() <= 24
        && id
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit());
    ok.then(|| format!("watch-{id}"))
}

/// Only https pages with a real host load in a Watch tab, and never the signal host. (Scripted
/// test builds also allow the local stand-in server named by CAL_TEST_WATCH_LOCAL.)
pub fn allowed(url: &Url) -> bool {
    let https = url.scheme() == "https"
        && url
            .host_str()
            .is_some_and(|h| !h.is_empty() && h != SIGNAL_HOST);
    https || test_base().is_some_and(|b| url.as_str().starts_with(&b))
}

/// Scripted tests only: the stand-in server's address, which must be plain http on 127.0.0.1.
pub fn test_base() -> Option<String> {
    #[cfg(feature = "e2e")]
    {
        std::env::var("CAL_TEST_WATCH_LOCAL")
            .ok()
            .filter(|b| b.starts_with("http://127.0.0.1:") && b.ends_with('/'))
    }
    #[cfg(not(feature = "e2e"))]
    {
        None
    }
}

/// A site address as typed, checked: https only.
pub fn parse_site(text: &str) -> Result<Url, String> {
    let url = Url::parse(text.trim()).map_err(|_| "That is not a web address.".to_string())?;
    if !allowed(&url) {
        return Err("A site has to start with https://".into());
    }
    Ok(url)
}

/// Which Stage key a navigation is, when it is a signal from the page script.
pub fn signal_key(url: &Url) -> Option<&'static str> {
    if url.scheme() != "https" || url.host_str() != Some(SIGNAL_HOST) {
        return None;
    }
    let last = url.path_segments()?.next_back()?.to_ascii_lowercase();
    SIGNAL_KEYS.iter().copied().find(|k| *k == last)
}

/// The link in a `/open?…` signal, when it is one a tab may load.
pub fn signal_link(url: &Url) -> Option<Url> {
    if url.scheme() != "https" || url.host_str() != Some(SIGNAL_HOST) || url.path() != "/open" {
        return None;
    }
    let text = percent_decode(url.query()?)?;
    let link = Url::parse(&text).ok()?;
    // an http link is asked for over https, like everything a tab opens
    let link = if link.scheme() == "http" && !allowed(&link) {
        Url::parse(&text.replacen("http://", "https://", 1)).ok()?
    } else {
        link
    };
    allowed(&link).then_some(link)
}

/// Undoes `encodeURIComponent`. None for anything that is not UTF-8 or is cut short.
fn percent_decode(text: &str) -> Option<String> {
    let b = text.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' {
            let hex = b.get(i + 1..i + 3)?;
            out.push(u8::from_str_radix(std::str::from_utf8(hex).ok()?, 16).ok()?);
            i += 3;
        } else {
            out.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

pub fn profile(data_dir: &Path) -> PathBuf {
    data_dir.join(PROFILE_DIR)
}

fn open_labels<R: Runtime>(app: &AppHandle<R>) -> Vec<String> {
    app.webviews()
        .into_keys()
        .filter(|l| l.starts_with("watch-"))
        .collect()
}

/// Opens a Watch tab at `bounds`, or shows the one already open there (kept where it was).
/// Returns the tab's label.
pub fn open<R: Runtime>(
    app: &AppHandle<R>,
    id: &str,
    url: &str,
    bounds: Bounds,
    data_dir: &Path,
    #[allow(unused_variables)] browser_args: &str,
) -> Result<String, String> {
    let label = label(id).ok_or("That site has a bad id.")?;
    let bounds = bounds.clean().ok_or("That is not a place for a tab.")?;
    if let Some(w) = app.get_webview(&label) {
        w.set_bounds(bounds.rect()).map_err(|e| e.to_string())?;
        w.show().map_err(|e| e.to_string())?;
        #[cfg(target_os = "windows")]
        resume(&w);
        return Ok(label);
    }
    if open_labels(app).len() >= MAX_OPEN {
        return Err(format!("{MAX_OPEN} tabs are open. Close one first."));
    }
    let url = parse_site(url)?;
    ensure_keeper(app, data_dir, browser_args);
    let main = app
        .get_window("main")
        .ok_or("The main window is not there.")?;
    let nav_app = app.clone();
    let nav_label = label.clone();
    let new_app = app.clone();
    let new_label = label.clone();
    let builder = WebviewBuilder::new(&label, WebviewUrl::External(url))
        .data_directory(profile(data_dir))
        .initialization_script(PAGE_SCRIPT)
        .on_navigation(move |u| {
            if let Some(key) = signal_key(u) {
                let _ = nav_app.emit_to(
                    "main",
                    "watch-key",
                    json!({ "label": nav_label, "key": key }),
                );
                return false;
            }
            if u.host_str() == Some(SIGNAL_HOST) {
                // a link the person clicked that asks for a new tab
                if let Some(link) = signal_link(u) {
                    tell_popup(&nav_app, &nav_label, &link, true);
                }
                return false;
            }
            allowed(u)
        })
        // Everything else that asks for a new window: it never opens one, and it never replaces the
        // page it came from. The app says a pop-up was blocked, or opens a tab where you allowed it.
        .on_new_window(move |u, _| {
            if allowed(&u) {
                tell_popup(&new_app, &new_label, &u, false);
            }
            NewWindowResponse::Deny
        })
        .on_page_load(|w, load| {
            tell_page(&w, load.event() == PageLoadEvent::Started, load.url());
        })
        .on_document_title_changed(|w, title| {
            let title: String = title.chars().filter(|c| !c.is_control()).take(120).collect();
            let _ = w.emit_to(
                "main",
                "watch-page",
                json!({ "label": w.label(), "title": title, "url": w.url().ok().filter(allowed).map(|u| u.to_string()) }),
            );
        })
        .on_download(download_rule(app.clone(), label.clone(), data_dir.to_path_buf()));
    #[cfg(target_os = "windows")]
    let builder = builder.additional_browser_args(browser_args);
    let pos = LogicalPosition::new(bounds.x, bounds.y);
    let size = LogicalSize::new(bounds.w, bounds.h);
    let view = main
        .add_child(builder, pos, size)
        .map_err(|e| format!("Could not open the tab: {e}"))?;
    #[cfg(target_os = "windows")]
    windows_hooks(app, &view, &label);
    #[cfg(not(target_os = "windows"))]
    let _ = view;
    Ok(label)
}

/// Tells the page a tab asked for a new window. `link`: a link the person clicked.
fn tell_popup<R: Runtime>(app: &AppHandle<R>, label: &str, url: &Url, link: bool) {
    let _ = app.emit_to(
        "main",
        "watch-popup",
        json!({ "label": label, "url": url.as_str(), "link": link }),
    );
}

/// Tells the page where a tab is, for the address bar.
fn tell_page<R: Runtime>(w: &tauri::Webview<R>, loading: bool, url: &Url) {
    if allowed(url) {
        let _ = w.emit_to(
            "main",
            "watch-page",
            json!({ "label": w.label(), "url": url.as_str(), "loading": loading }),
        );
    }
}

/// Programs the person said yes to, and how many files each tab started lately (savefile.rs).
/// Locked for one look at a time; nothing else is locked while it is.
static GATE: std::sync::Mutex<crate::savefile::Gate> =
    std::sync::Mutex::new(crate::savefile::Gate::new());

/// The person said yes to a program a page wanted to save: that one file may be saved now.
pub fn allow_download(url: &str, name: &str) {
    if let Ok(mut g) = GATE.lock() {
        g.allow(url, name, std::time::Instant::now());
    }
}

/// What happens to a file a tab wants to save: PDF, EPUB and plain text go into the Library, every
/// other file into the Downloads folder (3.5.0). The page is told which, or why not.
///
/// The keeper has the same rule. On Linux every webview of one profile shares its download events,
/// and the first webview made (the keeper) is the one asked; `label` is empty for it.
fn download_rule<R: Runtime>(
    app: AppHandle<R>,
    label: String,
    data_dir: PathBuf,
) -> impl Fn(tauri::Webview<R>, DownloadEvent<'_>) -> bool + Send + Sync + 'static {
    // what was let through: its address and where it is written. A refused download is also reported
    // as finished (and failed), and on a Mac a finished one does not say where it is
    let taken = std::sync::Mutex::new(Vec::<(String, PathBuf)>::new());
    let tell = move |app: &AppHandle<R>, url: &Url, what: serde_json::Value| {
        let mut m = json!({ "label": label, "url": url.as_str() });
        if let (Some(m), Some(w)) = (m.as_object_mut(), what.as_object()) {
            m.extend(w.clone());
        }
        let _ = app.emit_to("main", "watch-download", m);
    };
    move |_, ev| match ev {
        DownloadEvent::Requested { url, destination } => {
            use crate::savefile::Verdict;
            let library = library_name(destination, &url);
            let name = library
                .clone()
                .unwrap_or_else(|| file_name(destination, &url));
            if library.is_none() {
                let site = url.host_str().unwrap_or_default().to_string();
                let verdict = GATE.lock().map_or(Verdict::Flood, |mut g| {
                    g.check(&site, url.as_str(), &name, std::time::Instant::now())
                });
                match verdict {
                    Verdict::Save => {}
                    Verdict::Ask => {
                        tell(&app, &url, json!({ "ask": name }));
                        return false;
                    }
                    Verdict::Flood => {
                        tell(&app, &url, json!({ "flood": true }));
                        return false;
                    }
                }
            }
            let Some(to) = crate::reader::download_to(&name) else {
                tell(&app, &url, json!({ "failed": name }));
                return false;
            };
            destination.clone_from(&to);
            if let Ok(mut t) = taken.lock() {
                t.push((url.to_string(), to));
            }
            let kind = if library.is_some() { "library" } else { "file" };
            tell(&app, &url, json!({ kind: name }));
            true
        }
        DownloadEvent::Finished { url, path, success } => {
            let ours = taken.lock().ok().and_then(|mut t| {
                let at = t.iter().position(|(u, _)| *u == url.as_str())?;
                Some(t.swap_remove(at).1)
            });
            if let Some(to) = ours {
                crate::reader::download_done(&app, &data_dir, path.or(Some(to)), success);
            }
            true
        }
        _ => true,
    }
}

/// The name for a file that goes into Downloads: what the browser suggests (it knows the name the
/// site sent), else the end of the address. Made safe either way.
fn file_name(suggested: &Path, url: &Url) -> String {
    let suggested = suggested
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .filter(|n| !n.is_empty());
    let from_url = || {
        url.path_segments()
            .and_then(|mut s| s.next_back().map(str::to_string))
            .unwrap_or_default()
    };
    crate::savefile::safe_name(&suggested.unwrap_or_else(from_url))
}

/// The name a download gets when it belongs in the Library (PDF, EPUB, plain text), else none.
/// The browser's own suggestion comes first: it knows the name the site sent.
fn library_name(suggested: &Path, url: &Url) -> Option<String> {
    let from_url = url
        .path_segments()
        .and_then(|mut s| s.next_back().map(str::to_string))
        .unwrap_or_default();
    let suggested = suggested
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    [suggested, from_url]
        .into_iter()
        .find(|n| crate::reader::library_kind(n))
}

/// Goes to an address in an open tab (the address bar). Only addresses a tab may load.
pub fn go<R: Runtime>(app: &AppHandle<R>, label: &str, url: &str) -> Result<(), String> {
    let url = parse_site(url)?;
    let w = watch_view(app, label).ok_or("That tab is not open.")?;
    w.navigate(url).map_err(|e| e.to_string())
}

/// Back, forward, reload or stop. Anything else is refused.
pub fn step<R: Runtime>(app: &AppHandle<R>, label: &str, what: &str) -> Result<(), String> {
    let w = watch_view(app, label).ok_or("That tab is not open.")?;
    match what {
        "back" => w.eval("history.back()"),
        "forward" => w.eval("history.forward()"),
        "stop" => w.eval("window.stop()"),
        "reload" => w.reload(),
        _ => return Err("A tab cannot do that.".into()),
    }
    .map_err(|e| e.to_string())
}

/// Windows only: the page's own fullscreen button reported to the app (for Stage mode), and
/// camera, microphone, location and notification requests refused without asking.
#[cfg(target_os = "windows")]
fn windows_hooks<R: Runtime>(app: &AppHandle<R>, view: &tauri::Webview<R>, label: &str) {
    use webview2_com::IsDocumentPlayingAudioChangedEventHandler;
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_8;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2, COREWEBVIEW2_PERMISSION_STATE_DENY,
    };
    use webview2_com::{
        ContainsFullScreenElementChangedEventHandler, PermissionRequestedEventHandler,
    };
    use windows::core::Interface;
    let app = app.clone();
    let label = label.to_string();
    let audio_app = app.clone();
    let audio_label = label.clone();
    let token_label = label.clone();
    let _ = view.with_webview(move |pw| {
        // SAFETY: WebView2 COM calls made on the webview's own thread, which is where
        // `with_webview` runs this closure; the handlers only read flags and emit an event.
        unsafe {
            let Ok(core) = pw.controller().CoreWebView2() else {
                return;
            };
            let full = ContainsFullScreenElementChangedEventHandler::create(Box::new(
                move |sender: Option<ICoreWebView2>, _| {
                    if let Some(s) = sender {
                        let mut on = windows::core::BOOL::default();
                        if s.ContainsFullScreenElement(&mut on).is_ok() {
                            let _ = app.emit_to(
                                "main",
                                "watch-fullscreen",
                                json!({ "label": label, "full": on.as_bool() }),
                            );
                        }
                    }
                    Ok(())
                },
            ));
            let mut token = 0i64;
            let _ = core.add_ContainsFullScreenElementChanged(&full, &mut token);
            let deny = PermissionRequestedEventHandler::create(Box::new(|_, args| {
                if let Some(a) = args {
                    let _ = a.SetState(COREWEBVIEW2_PERMISSION_STATE_DENY);
                }
                Ok(())
            }));
            let mut token2 = 0i64;
            let _ = core.add_PermissionRequested(&deny, &mut token2);
            // 2.9: whether the page is playing sound (Web Audio included), so auto-sleep never
            // takes a tab you are listening to
            let mut token3 = 0i64;
            if let Ok(c8) = core.cast::<ICoreWebView2_8>() {
                let audio_app = audio_app.clone();
                let audio_label = audio_label.clone();
                let report = move |c: &ICoreWebView2_8| {
                    let mut on = windows::core::BOOL::default();
                    if c.IsDocumentPlayingAudio(&mut on).is_ok() {
                        let _ = audio_app.emit_to(
                            "main",
                            "watch-key",
                            json!({ "label": audio_label, "key": if on.as_bool() { "audio-on" } else { "audio-off" } }),
                        );
                    }
                };
                let handler = IsDocumentPlayingAudioChangedEventHandler::create(Box::new(
                    move |sender: Option<ICoreWebView2>, _| {
                        if let Some(c) = sender.and_then(|s| s.cast::<ICoreWebView2_8>().ok()) {
                            report(&c);
                        }
                        Ok(())
                    },
                ));
                let _ = c8.add_IsDocumentPlayingAudioChanged(&handler, &mut token3);
            }
            if let Ok(mut t) = TOKENS.lock() {
                t.insert(token_label, [token, token2, token3]);
            }
        }
    });
}

/// WebView2 event tokens per tab (plain numbers, no handles), removed before the tab's webview is
/// destroyed: fullscreen, permissions, playing audio.
#[cfg(target_os = "windows")]
static TOKENS: std::sync::LazyLock<std::sync::Mutex<std::collections::HashMap<String, [i64; 3]>>> =
    std::sync::LazyLock::new(Default::default);

/// Removes a tab's WebView2 handlers (they would go with the webview anyway; this makes it explicit
/// and checkable). Runs on the webview's thread, before `close` is processed there.
#[cfg(target_os = "windows")]
fn unhook<R: Runtime>(view: &tauri::Webview<R>, label: &str) {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_8;
    use windows::core::Interface;
    let tokens = TOKENS.lock().ok().and_then(|mut t| t.remove(label));
    let Some([full, perm, audio]) = tokens else {
        return;
    };
    let _ = view.with_webview(move |pw| {
        // SAFETY: as in windows_hooks; removing handlers by the tokens they were added with.
        unsafe {
            let Ok(core) = pw.controller().CoreWebView2() else {
                return;
            };
            let _ = core.remove_ContainsFullScreenElementChanged(full);
            let _ = core.remove_PermissionRequested(perm);
            if let Ok(c8) = core.cast::<ICoreWebView2_8>() {
                let _ = c8.remove_IsDocumentPlayingAudioChanged(audio);
            }
        }
    });
}

/// Windows: a hidden tab stops using CPU but keeps its page (ICoreWebView2_3::TrySuspend). The
/// webview must already be hidden, or WebView2 refuses. The answer arrives as `watch-suspended`.
#[cfg(target_os = "windows")]
pub fn suspend<R: Runtime>(app: &AppHandle<R>, label: &str) -> Result<(), String> {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_3;
    use webview2_com::TrySuspendCompletedHandler;
    use windows::core::Interface;
    let view = watch_view(app, label).ok_or("That tab is not open.")?;
    let app = app.clone();
    let label = label.to_string();
    view.with_webview(move |pw| {
        // SAFETY: WebView2 COM call on the webview's own thread (with_webview); the handler only
        // emits an event.
        unsafe {
            let Some(c3) = pw
                .controller()
                .CoreWebView2()
                .ok()
                .and_then(|c| c.cast::<ICoreWebView2_3>().ok())
            else {
                let _ = app.emit_to(
                    "main",
                    "watch-suspended",
                    json!({ "label": label, "ok": false }),
                );
                return;
            };
            let done_app = app.clone();
            let done_label = label.clone();
            let handler = TrySuspendCompletedHandler::create(Box::new(move |res, ok| {
                let _ = done_app.emit_to(
                    "main",
                    "watch-suspended",
                    json!({ "label": done_label, "ok": res.is_ok() && ok }),
                );
                Ok(())
            }));
            if c3.TrySuspend(&handler).is_err() {
                let _ = app.emit_to(
                    "main",
                    "watch-suspended",
                    json!({ "label": label, "ok": false }),
                );
            }
        }
    })
    .map_err(|e| e.to_string())
}

/// Elsewhere there is no suspend: hidden tabs stay as they are until they sleep.
#[cfg(not(target_os = "windows"))]
pub fn suspend<R: Runtime>(_app: &AppHandle<R>, _label: &str) -> Result<(), String> {
    Err("Pausing a hidden tab is only possible on Windows.".into())
}

/// Windows: a suspended tab resumes when shown; Resume makes sure.
#[cfg(target_os = "windows")]
fn resume<R: Runtime>(view: &tauri::Webview<R>) {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_3;
    use windows::core::Interface;
    let _ = view.with_webview(|pw| {
        // SAFETY: WebView2 COM call on the webview's own thread.
        unsafe {
            if let Some(c3) = pw
                .controller()
                .CoreWebView2()
                .ok()
                .and_then(|c| c.cast::<ICoreWebView2_3>().ok())
            {
                let _ = c3.Resume();
            }
        }
    });
}

/// Mutes or unmutes a tab (Stream privacy covers a private site). Windows mutes the whole page,
/// Web Audio included; elsewhere every audio and video element is muted.
pub fn set_muted<R: Runtime>(app: &AppHandle<R>, label: &str, on: bool) -> Result<(), String> {
    let view = watch_view(app, label).ok_or("That tab is not open.")?;
    #[cfg(target_os = "windows")]
    {
        use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_8;
        use windows::core::Interface;
        view.with_webview(move |pw| {
            // SAFETY: WebView2 COM call on the webview's own thread.
            unsafe {
                if let Some(c8) = pw
                    .controller()
                    .CoreWebView2()
                    .ok()
                    .and_then(|c| c.cast::<ICoreWebView2_8>().ok())
                {
                    let _ = c8.SetIsMuted(on);
                }
            }
        })
        .map_err(|e| e.to_string())
    }
    #[cfg(not(target_os = "windows"))]
    {
        view.eval(mute_script(on)).map_err(|e| e.to_string())
    }
}

pub fn set_bounds<R: Runtime>(
    app: &AppHandle<R>,
    label: &str,
    bounds: Bounds,
) -> Result<(), String> {
    let bounds = bounds.clean().ok_or("That is not a place for a tab.")?;
    match watch_view(app, label) {
        Some(w) => w.set_bounds(bounds.rect()).map_err(|e| e.to_string()),
        None => Err("That tab is not open.".into()),
    }
}

/// Shows or hides one tab; hiding keeps its page (and pauses nothing by itself: the page decides).
pub fn set_shown<R: Runtime>(app: &AppHandle<R>, label: &str, shown: bool) -> Result<(), String> {
    match watch_view(app, label) {
        Some(w) => if shown { w.show() } else { w.hide() }.map_err(|e| e.to_string()),
        None => Err("That tab is not open.".into()),
    }
}

/// A fixed script, never page text: pauses every video and sound on the page.
const PAUSE_SCRIPT: &str = "document.querySelectorAll('video,audio').forEach(function (m) { try { m.pause(); } catch (e) {} });";

/// Pauses a tab's media (a tab in the background, the window minimised). The page may start it
/// again; that is the page's business.
pub fn pause_media<R: Runtime>(app: &AppHandle<R>, label: &str) -> Result<(), String> {
    match watch_view(app, label) {
        Some(w) => w.eval(PAUSE_SCRIPT).map_err(|e| e.to_string()),
        None => Err("That tab is not open.".into()),
    }
}

/// Hides every tab (another section, a dialog over Watch, the window minimised).
pub fn hide_all<R: Runtime>(app: &AppHandle<R>) {
    for l in open_labels(app) {
        if let Some(w) = app.get_webview(&l) {
            let _ = w.hide();
        }
    }
}

/// Closes a tab: its webview is destroyed, so its sound stops and its process can go.
pub fn close<R: Runtime>(app: &AppHandle<R>, label: &str) -> Result<(), String> {
    match watch_view(app, label) {
        Some(w) => {
            #[cfg(target_os = "windows")]
            unhook(&w, label);
            w.close().map_err(|e| e.to_string())
        }
        None => Ok(()),
    }
}

/// Puts a tab to sleep: reads the address it is on now (single-page sites included: the webview
/// reports its current address, not the one it loaded), keeps the browser process alive with the
/// keeper, then destroys the tab's webview. Returns the address to wake it at (https only), or
/// None when it was on something else (it then wakes at the site's own address).
pub fn unload<R: Runtime>(
    app: &AppHandle<R>,
    label: &str,
    data_dir: &Path,
    browser_args: &str,
) -> Result<Option<String>, String> {
    let Some(view) = watch_view(app, label) else {
        return Ok(None); // already asleep or never opened: nothing to do
    };
    let url = view.url().ok().filter(allowed).map(|u| u.to_string());
    ensure_keeper(app, data_dir, browser_args);
    close(app, label)?;
    Ok(url)
}

/// Makes the keeper webview if it is not there: hidden, 1 by 1, on `about:blank`, on Watch's
/// profile. Nothing loads in it (every navigation is refused).
fn ensure_keeper<R: Runtime>(
    app: &AppHandle<R>,
    data_dir: &Path,
    #[allow(unused_variables)] browser_args: &str,
) {
    if app.get_webview(KEEPER_LABEL).is_some() {
        return;
    }
    let Some(main) = app.get_window("main") else {
        return;
    };
    let Ok(blank) = Url::parse("about:blank") else {
        return;
    };
    // On Linux every webview on one profile shares one web context, and downloads are reported
    // to the context, so the keeper (made first) hears the tabs' downloads: it has the same
    // rule, and tells the page as a tab does.
    let builder = WebviewBuilder::new(KEEPER_LABEL, WebviewUrl::External(blank))
        .data_directory(profile(data_dir))
        .on_navigation(|u| u.as_str() == "about:blank")
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_download(download_rule(
            app.clone(),
            String::new(),
            data_dir.to_path_buf(),
        ));
    #[cfg(target_os = "windows")]
    let builder = builder.additional_browser_args(browser_args);
    if let Ok(k) = main.add_child(
        builder,
        LogicalPosition::new(0.0, 0.0),
        LogicalSize::new(1.0, 1.0),
    ) {
        let _ = k.hide();
    }
}

/// Is the keeper there (Settings and the tests ask)?
pub fn keeper_alive<R: Runtime>(app: &AppHandle<R>) -> bool {
    app.get_webview(KEEPER_LABEL).is_some()
}

/// Closes every tab and the keeper (Clear Watch browsing data, and the app closing): the browser
/// process can then end.
pub fn close_all<R: Runtime>(app: &AppHandle<R>) {
    for l in open_labels(app) {
        let _ = close(app, &l);
    }
    if let Some(k) = app.get_webview(KEEPER_LABEL) {
        let _ = k.close();
    }
}

/// The address a tab is on now (for "Open this tab in Opera GX"), https only.
pub fn current_url<R: Runtime>(app: &AppHandle<R>, label: &str) -> Option<Url> {
    watch_view(app, label)
        .and_then(|w| w.url().ok())
        .filter(allowed)
}

/// The labels of the open tabs.
pub fn open_tabs<R: Runtime>(app: &AppHandle<R>) -> Vec<String> {
    open_labels(app)
}

fn watch_view<R: Runtime>(app: &AppHandle<R>, label: &str) -> Option<tauri::Webview<R>> {
    if !label.starts_with("watch-") {
        return None; // never another webview, whatever the page sends
    }
    app.get_webview(label)
}

/// "Clear Watch browsing data": closes every tab, then deletes the profile folder. Returns the
/// bytes it held. Fails, and deletes nothing more, if a file is still in use.
pub fn clear_data<R: Runtime>(app: &AppHandle<R>, data_dir: &Path) -> Result<u64, String> {
    close_all(app);
    // a tab that is closing can still write its last cookies or cache entries for a moment, so
    // the folder is deleted until it stays deleted (a few tries, a fifth of a second apart)
    let mut freed = 0;
    for _ in 0..CLEAR_TRIES {
        std::thread::sleep(std::time::Duration::from_millis(CLEAR_WAIT_MS));
        freed += clear_profile(data_dir)?;
        std::thread::sleep(std::time::Duration::from_millis(CLEAR_WAIT_MS));
        if !profile(data_dir).exists() {
            break;
        }
    }
    Ok(freed)
}
const CLEAR_TRIES: usize = 5;
const CLEAR_WAIT_MS: u64 = 200;

/// The deleting half of `clear_data`, testable without a window.
pub fn clear_profile(data_dir: &Path) -> Result<u64, String> {
    let dir = profile(data_dir);
    if !dir.exists() {
        return Ok(0);
    }
    let size = dir_size(&dir, 0);
    fs::remove_dir_all(&dir)
        .map_err(|e| format!("Some of it is still in use ({e}). Close Internet and try again."))?;
    Ok(size)
}

fn dir_size(dir: &Path, depth: usize) -> u64 {
    if depth > SIZE_DEPTH {
        return 0;
    }
    let Ok(rd) = fs::read_dir(dir) else { return 0 };
    rd.flatten()
        .map(|e| match e.file_type() {
            Ok(t) if t.is_dir() => dir_size(&e.path(), depth + 1),
            Ok(t) if t.is_file() => e.metadata().map(|m| m.len()).unwrap_or(0),
            _ => 0, // links are not followed
        })
        .sum()
}

/// How much the profile holds now (Settings › Privacy shows it).
pub fn profile_size(data_dir: &Path) -> u64 {
    let dir = profile(data_dir);
    if dir.exists() {
        dir_size(&dir, 0)
    } else {
        0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn labels_only_from_plain_ids() {
        assert_eq!(label("abc123").as_deref(), Some("watch-abc123"));
        let long = "a".repeat(25);
        for bad in ["", "ABC", "a-b", "a b", "../x", long.as_str()] {
            assert!(label(bad).is_none(), "{bad}");
        }
        assert_eq!(
            label("main").as_deref(),
            Some("watch-main"),
            "a plain id is prefixed, never a bare label"
        );
    }

    #[test]
    fn https_only() {
        assert!(parse_site("https://www.youtube.com").is_ok());
        assert!(parse_site("  https://twitch.tv/x  ").is_ok());
        for bad in [
            "http://example.org",
            "file:///C:/x",
            "javascript:alert(1)",
            "https://",
            "example.org",
            "data:text/html,x",
            "https://helium-watch.invalid/key/t",
        ] {
            assert!(parse_site(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn signals_are_only_the_three_keys_on_the_reserved_host() {
        let u = |s: &str| Url::parse(s).unwrap();
        assert_eq!(
            signal_key(&u("https://helium-watch.invalid/key/t")),
            Some("t")
        );
        assert_eq!(
            signal_key(&u("https://helium-watch.invalid/key/Escape")),
            Some("escape")
        );
        assert_eq!(
            signal_key(&u("https://helium-watch.invalid/key/f11")),
            Some("f11")
        );
        assert_eq!(
            signal_key(&u("https://helium-watch.invalid/key/save_data")),
            None
        );
        for k in ["ctrltab", "ctrlshifttab", "audio-on", "audio-off"] {
            assert_eq!(
                signal_key(&u(&format!("https://helium-watch.invalid/key/{k}"))),
                Some(k),
                "2.9 signal {k}"
            );
        }
        assert_eq!(signal_key(&u("https://example.org/key/t")), None);
        assert_eq!(signal_key(&u("http://helium-watch.invalid/key/t")), None);
        assert!(
            !allowed(&u("https://helium-watch.invalid/key/t")),
            "the signal host never loads"
        );
    }

    #[test]
    fn a_clicked_link_is_read_back_and_checked() {
        let u = |s: &str| Url::parse(s).unwrap();
        let link = |s: &str| signal_link(&u(s)).map(|l| l.to_string());
        assert_eq!(
            link(
                "https://helium-watch.invalid/open?https%3A%2F%2Fexample.org%2Fa%3Fb%3Dc%26d%3D%25"
            ),
            Some("https://example.org/a?b=c&d=%".into())
        );
        assert_eq!(
            link("https://helium-watch.invalid/open?http%3A%2F%2Fexample.org%2F"),
            Some("https://example.org/".into()),
            "asked for over https"
        );
        for bad in [
            "https://helium-watch.invalid/open",
            "https://helium-watch.invalid/open?",
            "https://helium-watch.invalid/open?javascript%3Aalert(1)",
            "https://helium-watch.invalid/open?file%3A%2F%2F%2Fetc%2Fpasswd",
            "https://helium-watch.invalid/open?https%3A%2F%2Fhelium-watch.invalid%2Fkey%2Ft",
            "https://helium-watch.invalid/open?https%3A%2F%2Fexample.org%2F%E0%A4",
            "https://helium-watch.invalid/open?%2",
            "https://example.org/open?https%3A%2F%2Fexample.org",
        ] {
            assert_eq!(link(bad), None, "{bad}");
        }
    }

    // A frame's page must never be sent to the reserved address: on Windows this script runs in
    // frames too, and a player that did so showed "can't reach this page" (fixed in 3.3.1).
    #[test]
    fn only_the_top_page_ever_navigates_to_signal() {
        let uses: Vec<_> = PAGE_SCRIPT.match_indices("location.assign").collect();
        assert_eq!(uses.len(), 2);
        assert!(PAGE_SCRIPT.contains("if (top) { try { location.assign(host + what)"));
        let link = PAGE_SCRIPT.find("helium-watch.invalid/open?").unwrap();
        let frames_stop = PAGE_SCRIPT.find("if (!top) return;").unwrap();
        assert!(frames_stop < link, "a frame has left the script by then");
        assert!(
            !PAGE_SCRIPT.contains("window.open ="),
            "a pop-up never replaces the page"
        );
    }

    #[test]
    fn papers_and_books_are_named_for_the_library() {
        let u = |s: &str| Url::parse(s).unwrap();
        let name = |p: &str, url: &str| library_name(Path::new(p), &u(url));
        assert_eq!(
            name("/tmp/Paper one.pdf", "https://a.org/get?id=1").as_deref(),
            Some("Paper one.pdf")
        );
        assert_eq!(
            name("", "https://a.org/x/book.EPUB").as_deref(),
            Some("book.EPUB")
        );
        assert_eq!(name("/tmp/setup.exe", "https://a.org/setup.exe"), None);
        assert_eq!(name("", "https://a.org/"), None);
    }

    #[test]
    fn bounds_from_the_page_are_checked() {
        let b = |x, y, w, h| Bounds { x, y, w, h }.clean();
        assert!(b(0.0, 0.0, 800.0, 600.0).is_some());
        assert!(b(0.0, 0.0, 0.0, 600.0).is_none());
        assert!(b(f64::NAN, 0.0, 10.0, 10.0).is_none());
        assert!(b(0.0, 0.0, f64::INFINITY, 10.0).is_none());
        assert!(b(-50.0, 0.0, 10.0, 10.0).is_none());
        assert!(b(0.0, 0.0, 1e9, 10.0).is_none());
    }

    #[test]
    fn clearing_the_profile_reports_its_size_and_removes_it() {
        let dir = std::env::temp_dir().join(format!("helium-watch-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let p = profile(&dir);
        fs::create_dir_all(p.join("EBWebView/Default")).unwrap();
        fs::write(p.join("EBWebView/Default/Cookies"), vec![1u8; 1500]).unwrap();
        fs::write(p.join("Local State"), vec![2u8; 500]).unwrap();
        assert_eq!(profile_size(&dir), 2000);
        assert_eq!(clear_profile(&dir).unwrap(), 2000);
        assert!(!p.exists());
        assert_eq!(clear_profile(&dir).unwrap(), 0, "nothing there is fine");
        let _ = fs::remove_dir_all(&dir);
    }
}
