# 009. Quick capture opens in the main window, not a second one

## Context
A global hotkey should let the user jot something down from any program.

## Decision
The hotkey (Ctrl + Alt + H, `tauri-plugin-global-shortcut`) shows the existing window with a
capture box, then hides or minimises it again if that is how it was. The combination is fixed.

## Alternatives considered
- A small second window: nicer (nothing else appears), but a second webview costs memory while
  open, must be created with exactly the same WebView2 settings as the others (a mismatch was
  the cause of an earlier start-up crash), and cannot be tested on Windows from the build machine.
- Ctrl + Shift + Space or Ctrl + Alt + Space: already used by common tools (password managers,
  assistants).

## Consequences
- The whole window appears for a moment rather than a small box.
- Works only while the app is running (open, minimised or in the tray).
- New dependency: `tauri-plugin-global-shortcut` 2 (MIT or Apache-2.0, maintained by the Tauri
  team). The page is given no permission to register shortcuts.
