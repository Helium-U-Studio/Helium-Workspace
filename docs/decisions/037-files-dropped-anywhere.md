# 037 — Files dropped anywhere go to the Library

## Context
The owner asked for any file, of any type, dropped anywhere in Helium (Watch and the Desktop included)
to be kept in the Library. The app page has HTML drag and drop of its own (cards, icons, notes,
Watch sites), and on Windows Tauri's own drag-and-drop handler stops HTML drag and drop inside a
web view, which is why the main window has had it off since 2.5. Site pages (Watch, Lab › Online,
Library › Browser, the reader) are other people's code with no bridge to Helium.

## Decision
- The app page keeps HTML drag and drop. A document-level handler takes any file drop that no
  section's own target took (`e.defaultPrevented`), and saves it: in one call up to 8 MB, else in
  8 MB parts that Rust appends to a part file, so no side holds a big file whole and the old
  1 GB limit goes.
- Site webviews keep Tauri's handler (on by default there), so Rust receives the paths of files
  dropped on them (`on_webview_event`, `DragDrop::Drop`), imports them with `library::import`,
  and tells the page with a `library-dropped` event. Only labels `watch-*` and `reader` count.
- On the Desktop a dropped file also gets an icon (a `file` item pointing at the Library file), in
  the folder shown or the folder it was dropped on.

## Alternatives considered
- Tauri's handler on the main window too (it gives paths, so the file could be copied without
  passing its bytes through IPC): breaks every HTML drag in the page on Windows. Rejected.
- Letting site pages receive dropped files (for uploads by dragging): Tauri's handler already
  took those drops before this change; the site's own upload button still works.

## Consequences
- A drop on a site page can no longer upload to that site by dragging; it goes to the Library.
- A page drop gives no path (web views do not expose one), so the Library keeps a copy and
  "Show in folder" shows that copy, not the original.
- Folders cannot be dropped from the page (a web view gives no access to their files): Helium says
  so and points to + Add files.
