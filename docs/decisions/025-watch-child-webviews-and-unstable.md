# 025: Watch tabs are child webviews in the main window, which turns on Tauri's `unstable` feature

## Context
2.8's Watch puts sites the owner adds (YouTube, Twitch, lecture players, anything https) inside the main window, one click from the rest of Helium. An `<iframe>` cannot do it: streaming sites refuse to be framed (`X-Frame-Options`, `frame-ancestors`), and allowing it would mean adding `frame-src https:` to the main page's strict content security policy. A separate window per site (as web apps and the reader do) works, but it is not "inside the main window". Opera GX itself cannot be embedded: no operating system lets one program host another's window as a real child view.

## Decision
Each Watch tab is a child webview of the main window, made with `Window::add_child` (`src-tauri/src/watch.rs`). That API exists in Tauri 2.13.1 only behind the `unstable` Cargo feature, so the new `watch` feature (on by default from 2.8.0-alpha.2) turns `tauri/unstable` on, and `tauri` stays pinned exactly while it is. The tab's pages get no capability; Tauri refuses every app command from a remote origin unless a capability with `remote` URLs allows it, and none does (`tauri-2.13.1/src/webview/mod.rs`, the ACL check before `run_plugin_invoke_handler`). Only https loads; new windows load in the same tab; downloads are refused; Watch has its own browsing profile folder (`watch-profile`), cleared from Settings › Privacy. The page script in a tab can send the app three keys (T, Esc, F11, for Stage mode) by starting a navigation to an unresolvable reserved host (`helium-watch.invalid`) that `on_navigation` refuses. Every Watch command is async, because creating a webview from a synchronous command deadlocks on Windows (wry#583).

## Alternatives considered
- `<iframe>`: blocked by the sites and by our own CSP (above).
- A docked window per site that follows the main window: kept as the fallback if child webviews misbehave on Windows or macOS at run time.
- Embedding Opera GX: impossible; it gets a Desktop tile and "Open this tab in Opera GX" instead.

## Consequences
- `unstable` is not covered by semver: a Tauri patch release can change or remove `add_child`. Upgrading Tauri now needs the Watch check and the whole in-app suite run again.
- With `unstable` on, every `WebviewWindow` is built as a window plus a child webview inside it. The whole in-app suite was run with it on (see docs/TESTING.md) on Linux; Windows and macOS are Untested until the owner runs W1 to W4.
- A child webview is drawn above the page, so nothing of the page's own can cover it. While a dialog, menu, the palette or Widgets is open the tab is hidden, and alerts and toasts get a strip at the bottom by shrinking the tab. In Stage mode this is how reminders still show over a Watch tab.
- The browsing profile lives outside the data file and is not encrypted by the workspace lock; Settings says so.
