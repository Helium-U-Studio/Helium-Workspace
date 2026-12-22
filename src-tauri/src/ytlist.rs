//! Reads every song of a YouTube playlist in a hidden in-app window (2.7.0).
//!
//! The direct request in `online::youtube_playlist` gets YouTube's first page (100 songs) but its
//! follow-up requests are refused by the live site, so long playlists stopped at 100. Here the
//! real playlist page is opened in a hidden window on the user's computer, and `ytlist.js` asks
//! for the next pages from inside it, with the page's own session details. The page reports back
//! by navigating to `helium-ytlist.invalid`, which `on_navigation` catches and cancels; the page
//! gets no access to the app (no IPC, no Tauri script). The window closes when done.

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};

const LABEL: &str = "ytlist";
const RESULT_HOST: &str = "helium-ytlist.invalid";
const SCRIPT: &str = include_str!("ytlist.js");
/// longest wait for the whole list; a 5,000-song list takes about 50 requests
const TIMEOUT: Duration = Duration::from_secs(60);
/// what the reader is doing right now, for the player's "Reading…" line and Copy details
static LIVE: Mutex<Option<Value>> = Mutex::new(None);
/// `{ running, secs, stage, trail, songs }` of the read in progress (or the last one)
pub fn progress() -> Value {
    LIVE.lock()
        .ok()
        .and_then(|l| l.clone())
        .unwrap_or_else(|| json!({ "running": false }))
}
const MAX_SONGS: usize = 5000;
const MAX_PARTS: u32 = 100;
const PLAYLIST_PAGE: &str = "https://www.youtube.com/playlist";

#[derive(Default)]
struct Got {
    parts: BTreeMap<u32, Vec<(String, String)>>,
    of: Option<u32>,
    complete: bool,
    error: String,
    /// where the window went, in order (host and path only): says where a read got stuck
    trail: Vec<String>,
    /// pages the window refused to load (host only)
    refused: Vec<String>,
    /// the page's last progress note
    stage: String,
}
const TRAIL_MAX: usize = 12;

/// Where the playlist page is: youtube.com, or the stand-in in scripted tests
fn page_base() -> String {
    #[cfg(feature = "e2e")]
    if let Ok(b) = std::env::var("CAL_TEST_YT_BASE") {
        return format!("{b}/playlist");
    }
    PLAYLIST_PAGE.to_string()
}

/// Hosts the hidden window may load: YouTube, its cookie question, and the stand-in in tests
fn may_load(url: &Url) -> bool {
    let host = url.host_str().unwrap_or("");
    let ok = url.scheme() == "https"
        && (host == "youtube.com"
            || host.ends_with(".youtube.com")
            // the cookie question is on consent.google.com, or a country's own (consent.google.co.uk)
            || (host.starts_with("consent.google.") && host.len() <= 32));
    #[cfg(feature = "e2e")]
    if std::env::var("CAL_TEST_YT_BASE").is_ok_and(|b| url.as_str().starts_with(&b)) {
        return true;
    }
    ok
}

/// One message from the page: `?i=part&n=parts&c=complete&e=error#base64(json [[id, title]])`
fn take_part(url: &Url, got: &mut Got) {
    let q: Map<String, Value> = url
        .query_pairs()
        .map(|(k, v)| (k.to_string(), Value::String(v.to_string())))
        .collect();
    let num = |k: &str| {
        q.get(k)
            .and_then(Value::as_str)
            .and_then(|v| v.parse::<u32>().ok())
    };
    // a progress note from the page (`?p=…`): where it has got to
    if let Some(p) = q.get("p").and_then(Value::as_str) {
        got.stage = p.chars().filter(|c| !c.is_control()).take(160).collect();
        return;
    }
    let (Some(i), Some(n)) = (num("i"), num("n")) else {
        return;
    };
    if n == 0 || n > MAX_PARTS || i >= n {
        return;
    }
    got.of = Some(n);
    got.complete = q.get("c").and_then(Value::as_str) == Some("1");
    got.error = q
        .get("e")
        .and_then(Value::as_str)
        .unwrap_or("")
        .chars()
        .take(200)
        .collect();
    let items = url
        .fragment()
        .and_then(|f| B64.decode(f).ok())
        .and_then(|b| serde_json::from_slice::<Vec<(String, String)>>(&b).ok())
        .unwrap_or_default();
    let clean = items
        .into_iter()
        .filter(|(id, _)| {
            id.len() == 11
                && id
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
        })
        .map(|(id, t)| {
            (
                id,
                t.chars().filter(|c| !c.is_control()).take(300).collect(),
            )
        })
        .collect();
    got.parts.insert(i, clean);
}

/// `{ ids, titles, complete, note }` for playlist `list`, read in the hidden window. Blocks the
/// calling thread (never call it on the window thread) for up to two minutes.
pub fn read(app: &AppHandle, list: &str, browser_args: &'static str) -> Result<Value, String> {
    if !(10..=60).contains(&list.len())
        || !list
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
    {
        return Err("That is not a YouTube playlist.".into());
    }
    // one read at a time: they share the hidden window, and a second would close the first's
    static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());
    let _turn = ONE_AT_A_TIME.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(w) = app.get_webview_window(LABEL) {
        let _ = w.destroy();
    }
    let url =
        Url::parse(&format!("{}?list={list}&hl=en", page_base())).map_err(|e| e.to_string())?;
    let shared = Arc::new((Mutex::new(Got::default()), Condvar::new()));
    let catcher = Arc::clone(&shared);
    let builder = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::External(url))
        .title("Reading the playlist")
        .visible(false)
        .skip_taskbar(true)
        .initialization_script(SCRIPT)
        .on_navigation(move |u| {
            if u.host_str() == Some(RESULT_HOST) {
                let (m, cv) = &*catcher;
                if let Ok(mut g) = m.lock() {
                    take_part(u, &mut g);
                }
                cv.notify_all();
                return false;
            }
            let ok = may_load(u);
            let (m, _) = &*catcher;
            if let Ok(mut g) = m.lock() {
                let step = format!("{}{}", u.host_str().unwrap_or(""), u.path());
                if g.trail.len() < TRAIL_MAX {
                    g.trail.push(step);
                }
                if !ok && g.refused.len() < TRAIL_MAX {
                    g.refused.push(u.host_str().unwrap_or("").to_string());
                }
            }
            ok
        })
        .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny);
    #[cfg(target_os = "windows")]
    let builder = builder.additional_browser_args(browser_args);
    #[cfg(not(target_os = "windows"))]
    let _ = browser_args;
    let window = builder
        .build()
        .map_err(|e| format!("The playlist reader could not open ({e})."))?;

    let (m, cv) = &*shared;
    let started = Instant::now();
    let mut g = m
        .lock()
        .map_err(|_| "The playlist reader stopped.".to_string())?;
    loop {
        if let Ok(mut l) = LIVE.lock() {
            *l = Some(
                json!({ "running": true, "secs": started.elapsed().as_secs(), "stage": g.stage, "trail": g.trail.join(" → "), "refused": g.refused }),
            );
        }
        let done = g.of.is_some_and(|n| g.parts.len() as u32 >= n);
        if done || started.elapsed() >= TIMEOUT {
            break;
        }
        let left = TIMEOUT.saturating_sub(started.elapsed());
        g = cv
            .wait_timeout(g, left.min(Duration::from_secs(1)))
            .map_err(|_| "The playlist reader stopped.".to_string())?
            .0;
    }
    let timed_out = !g.of.is_some_and(|n| g.parts.len() as u32 >= n);
    let mut ids = Vec::new();
    let mut titles = Map::new();
    for (id, t) in g.parts.values().flatten() {
        if ids.len() >= MAX_SONGS || titles.contains_key(id) {
            continue;
        }
        ids.push(Value::String(id.clone()));
        if !t.is_empty() {
            titles.insert(id.clone(), Value::String(t.clone()));
        }
    }
    let note = if timed_out {
        if g.refused.is_empty() {
            format!(
                "YouTube took too long to list everything (last page: {}).",
                g.trail.last().map_or("none", String::as_str)
            )
        } else {
            format!(
                "YouTube sent the reader to {}, which it does not open.",
                g.refused.join(", ")
            )
        }
    } else {
        g.error.clone()
    };
    let trail = format!(
        "{}{}",
        g.trail.join(" → "),
        if g.stage.is_empty() {
            String::new()
        } else {
            format!(" (last step: {})", g.stage)
        }
    );
    if let Ok(mut l) = LIVE.lock() {
        *l = Some(
            json!({ "running": false, "secs": started.elapsed().as_secs(), "stage": g.stage, "trail": trail, "songs": ids.len(), "timedOut": timed_out }),
        );
    }
    let complete = g.complete && !timed_out;
    drop(g);
    let _ = window.destroy();
    if ids.is_empty() {
        return Err(if note.is_empty() {
            format!("YouTube sent no songs (pages: {trail}).")
        } else {
            format!("{note} (pages: {trail})")
        });
    }
    Ok(json!({ "ids": ids, "titles": titles, "complete": complete, "note": note, "trail": trail }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parts_are_read_checked_and_bounded() {
        let mut g = Got::default();
        let items = B64.encode(
            serde_json::to_vec(&vec![
                ("abcdefghijk", "Song one"),
                ("bad id", "x"),
                ("lmnopqrstuv", "Two\u{7}"),
            ])
            .expect("json"),
        );
        take_part(
            &Url::parse(&format!("https://{RESULT_HOST}/r?i=0&n=2&c=0&e=#{items}")).expect("url"),
            &mut g,
        );
        assert_eq!(g.of, Some(2));
        assert_eq!(
            g.parts[&0],
            vec![
                ("abcdefghijk".to_string(), "Song one".to_string()),
                ("lmnopqrstuv".to_string(), "Two".to_string())
            ]
        );
        take_part(
            &Url::parse(&format!("https://{RESULT_HOST}/r?i=5&n=2#")).expect("url"),
            &mut g,
        );
        assert_eq!(g.parts.len(), 1, "a part past the end is ignored");
        take_part(
            &Url::parse(&format!("https://{RESULT_HOST}/r?i=0&n=999#")).expect("url"),
            &mut g,
        );
        assert_eq!(g.of, Some(2), "too many parts is ignored");
        take_part(
            &Url::parse(&format!(
                "https://{RESULT_HOST}/r?i=1&n=2&c=1&e=late#notbase64!"
            ))
            .expect("url"),
            &mut g,
        );
        assert!(g.complete && g.error == "late" && g.parts[&1].is_empty());
    }

    #[test]
    fn only_youtube_loads() {
        for (u, ok) in [
            ("https://www.youtube.com/playlist?list=x", true),
            ("https://consent.youtube.com/m", true),
            ("https://consent.google.com/save", true),
            ("https://consent.google.co.uk/save", true),
            (
                "https://consent.google.evil.example.com.attacker.example/",
                false,
            ),
            ("http://www.youtube.com/", false),
            ("https://evil.example/youtube.com", false),
            ("https://youtube.com.evil.example/", false),
        ] {
            assert_eq!(may_load(&Url::parse(u).expect("url")), ok, "{u}");
        }
    }
}
