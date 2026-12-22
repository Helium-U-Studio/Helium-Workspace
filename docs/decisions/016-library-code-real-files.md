# 016: Library › Code keeps real files

## Context
2.7 test 2 asks for "a VSC section in the Library which actually lets me write code and save it,
using the VS Code GUI". Code blocks (decision 015) live inside documents; this is for whole files.

## Decision
- Code files are ordinary files in `<data>/code`, folders allowed (code.rs). The page sends
  relative paths; Rust checks each part (no `..`, no absolute paths, no Windows device names, at
  most 8 folders deep) and joins them onto that folder, so nothing outside it is touched.
- They are edited with the bundled Monaco (015), one editor while the tab is shown, one model per
  open file (at most 20), auto save after 0.9 s by default. Writes are atomic.
- With the workspace lock on (013), files are sealed on disk like the rest of the data, and
  "Open in VS Code" is refused (VS Code would see sealed bytes).
- Deleting moves to `<data>/code/.trash`, emptied at the next start, so Undo works until then.

## Alternatives considered
- Keeping code in the data file: no way for VS Code to open it, and large files would bloat every save.
- Letting the user pick any folder on the computer: more useful, but needs a folder grant and makes
  the "nothing outside the folder" check a promise about the whole disk. Possible later.

## Consequences
- Files are backed up only by the user's own backups of the data folder, not by Helium's JSON backups.
- No language servers: colouring, brackets and find/replace, but no IntelliSense for Luau or Rust.
