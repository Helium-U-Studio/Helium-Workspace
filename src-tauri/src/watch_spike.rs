//! Spike for 2.8 "Watch": proves that everything Watch
//! needs from Tauri exists and type-checks, before any feature is built on it. Compiled only with
//! `--features watch-spike`, which also turns on Tauri's `unstable` feature; never part of a
//! release build, and nothing calls it.
//!
//! What it shows, by compiling (not by running):
//! - `Window::add_child` puts a second webview inside the main window (needs `unstable`);
//! - the builder options Watch relies on: its own profile folder, https-only navigation, no new
//!   windows, no downloads, an initialisation script, per-webview browser arguments (Windows);
//! - the child webview can be moved, sized, hidden, shown, zoomed, moved to another window and
//!   closed;
//! - on Windows, the WebView2 controller is reachable, so the page's own fullscreen button can be
//!   noticed (`ContainsFullScreenElementChanged`) and turned into Stage mode.
//!
//! Run-time behaviour on Windows and macOS is Untested: that is rows W1–W4 of the test matrix.

#![allow(dead_code)] // a spike: compiled to prove the API, deliberately never called

use std::path::PathBuf;

use tauri::webview::{DownloadEvent, NewWindowResponse, WebviewBuilder};
use tauri::{LogicalPosition, LogicalSize, Runtime, Url, Webview, WebviewUrl, Window};

/// Arguments a Watch tab would share with the player (autoplay, no background throttling).
/// Webviews with different arguments need different data folders, which Watch has anyway.
#[cfg(target_os = "windows")]
const WATCH_ARGS: &str = "--autoplay-policy=no-user-gesture-required --disable-background-timer-throttling --disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection";

/// Only https pages may load in a Watch tab, as in the reader window.
fn may_load(url: &Url) -> bool {
    url.scheme() == "https" && url.host_str().is_some_and(|h| !h.is_empty())
}

/// Builds one Watch tab as a child of `window`, with its own profile folder under `profile`.
pub fn open<R: Runtime>(
    window: &Window<R>,
    label: &str,
    url: Url,
    profile: PathBuf,
) -> tauri::Result<Webview<R>> {
    let builder = WebviewBuilder::new(label, WebviewUrl::External(url))
        .data_directory(profile)
        .incognito(false)
        .on_navigation(may_load)
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_download(|_, event| !matches!(event, DownloadEvent::Requested { .. }))
        // the page gets no bridge: this script only marks the page, it gives it nothing
        .initialization_script("window.__heliumWatch = true;")
        .auto_resize();
    #[cfg(target_os = "windows")]
    let builder = builder.additional_browser_args(WATCH_ARGS);
    window.add_child(
        builder,
        LogicalPosition::new(240.0, 48.0),
        LogicalSize::new(960.0, 540.0),
    )
}

/// Every operation Watch and Stage mode perform on a tab.
pub fn exercise<R: Runtime>(tab: &Webview<R>, other: &Window<R>) -> tauri::Result<()> {
    tab.set_position(LogicalPosition::new(0.0, 0.0))?;
    tab.set_size(LogicalSize::new(1280.0, 720.0))?;
    tab.set_bounds(tauri::Rect {
        position: LogicalPosition::new(0.0, 0.0).into(),
        size: LogicalSize::new(1920.0, 1080.0).into(),
    })?;
    tab.set_zoom(1.25)?;
    tab.hide()?;
    tab.show()?;
    tab.reparent(other)?;
    tab.close()
}

/// Windows: be told when the page enters or leaves its own fullscreen, so Stage mode can follow.
#[cfg(target_os = "windows")]
pub fn watch_fullscreen<R: Runtime>(
    tab: &Webview<R>,
    on_change: impl Fn(bool) + Send + 'static,
) -> tauri::Result<()> {
    use webview2_com::ContainsFullScreenElementChangedEventHandler;
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2;

    tab.with_webview(move |pw| {
        // SAFETY: WebView2 COM calls on the webview's own thread, which is where `with_webview`
        // runs this closure; the handler only reads a flag and calls back.
        unsafe {
            let Ok(core) = pw.controller().CoreWebView2() else {
                return;
            };
            let handler = ContainsFullScreenElementChangedEventHandler::create(Box::new(
                move |sender: Option<ICoreWebView2>, _| {
                    if let Some(s) = sender {
                        let mut full = windows::core::BOOL::default();
                        if s.ContainsFullScreenElement(&mut full).is_ok() {
                            on_change(full.as_bool());
                        }
                    }
                    Ok(())
                },
            ));
            let mut token = 0i64;
            let _ = core.add_ContainsFullScreenElementChanged(&handler, &mut token);
        }
    })
}
