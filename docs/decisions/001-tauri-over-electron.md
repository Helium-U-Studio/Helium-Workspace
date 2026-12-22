# 001: Tauri and Rust instead of Electron

**Context.** 1.x shipped Chromium and Node: a 159 MB download.
**Decision.** Rebuild on Tauri 2 with a Rust backend and the system web view.
**Alternatives.** Stay on Electron (large, simple); native UI in Rust (rewrite of the whole interface).
**Consequences.** 7 MB installer. Rendering differs per OS (WebView2, WebKit), so each platform needs its own test run. Windows builds are cross-compiled here and cannot be launched in this environment.
