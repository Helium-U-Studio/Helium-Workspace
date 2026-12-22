# 040 — Full screen hides the app's own title bar, and Stage is borderless

Date: 2026-12-20. Status: accepted. Version: 3.0.1-alpha.6.

## Context

Two things were reported together: that a site shown in the Lab, the Library or Watch should be
able to go full screen and borderless, and that F11 "doesn't work any more".

They turned out to share a cause and a half.

**The bug.** `toggle_fullscreen` took a `tauri::WebviewWindow` argument. Tauri resolves that from
the webview that called the command, and only while that webview is its window's one and only
webview. A site tab — Watch, Lab › Online or Library › Browser — is a second webview in the *same*
window (watch.rs). So from the first site tab of a session onwards, the command failed with
`current webview is not a WebviewWindow`, and the page threw the rejection away. F11 worked until
they opened a browser surface, and silently did nothing afterwards. Watch (2.8) started this;
3.0.1 put browsers in the Lab and the Library too, which is why it became constant.

The same lookup, `get_webview_window("main")`, answers `None` for the same reason, and seven other
places used it: the lock screen's reload, the theme and zoom in Settings, an alarm raising the
window over everything, stopping that, the tray's "show", and quick capture in and out. All of them
were quietly dead once a site tab existed.

**The half.** Even when it reached Rust, full screen looked like nothing. On Windows and Linux the
window is built with `decorations(false)` and the page draws its own title bar, so there is no OS
chrome for full screen to hide: all it gained was the strip of screen the taskbar sat on. Nothing
in the CSS reacted to the window being full screen.

## Decision

**Look the window up by name, never by caller.** `main_window(app)` uses `get_window("main")`,
which returns the operating-system window and keeps answering however many webviews it holds.
`main_webview(app)` uses `get_webview("main")` for the two things that are the page's rather than
the window's (running a script in it, and the zoom). Every one of the ten call sites now uses one
or the other. This also means a site tab can never put the app full screen by calling in: these
commands always act on `main`.

**Full screen hides the app's own title bar**, since that is the only chrome there is. The side bar
stays, so the app is still usable. Because the title bar carries the close and minimise buttons and
there is no OS frame behind it, full screen **always shows a way back**: a pill in the top-right
corner reading "Leave full screen (F11)". Nothing may hide it — except Stage, where the site owns
the whole screen and Esc, T and the Stage bar are already the way out.

**Stage takes the window full screen too**, on all three site surfaces and for a local video or the
YouTube player. That is what makes it borderless rather than merely chrome-less. Stage remembers
whether the window was already full screen when it started, so leaving Stage does not drop someone
out of the full screen they chose with F11.

`set_fullscreen(on)` and `is_fullscreen()` were added beside `toggle_fullscreen`, because Stage
needs to set a state rather than flip one, and the page needs to read the state at startup (a
window can be full screen before the page has drawn). Both read the state back from the window
rather than assuming it: a window manager is free to refuse, and the page never claims to be full
screen when the window is not.

## Alternatives considered

- **Keeping `WebviewWindow` and passing the label from the page.** Rejected: the page would be
  telling Rust which window to act on, which is both unnecessary and a thing to validate. The
  window's name is known.
- **Hiding the side bar in full screen as well.** Rejected: it would leave the pill as the only
  control on screen, and F11 is not a presentation mode — Stage is.
- **No pill, and trusting F11 to get you out.** Rejected. With no OS frame, a full-screen window
  whose title bar is hidden and whose F11 fails for any reason cannot be closed at all. The way out
  must be on screen.
- **Leaving Stage and full screen independent, as 2.8 had them.** Rejected: "borderless" was the
  request, and a cinema view that stops at the window edge is not that. The remembered state keeps
  the two from fighting.

## Consequences

- Ten call sites changed from `get_webview_window("main")` to `get_window("main")` or
  `get_webview("main")`. Anything added later that needs the main window must use `main_window` or
  `main_webview`, not the caller's webview — the doc comment on `main_window` says why.
- A new in-app check calls every affected command *after* making a site tab, so this cannot come
  back unnoticed. It fails on the build before this one.
- Nothing about the data file changed; the full-screen state is the window's, not a setting.
  Schema stays 8.
- Not verifiable on this machine: whether Windows actually covers the taskbar for a window built
  with `decorations(false)`. The state flips correctly and the page follows it, which is what the
  Linux build can show. It is checked by hand on Windows.
