# 043: Page text in the data file, page pictures in doc-media/

Date: 2026-12-21 (3.1.0-alpha.1)

## Context
Project pages hold long text and pictures. Library documents keep pictures inside the text as
`data:` URLs, which makes the data file, every save and all 80 undo steps carry them. The `media/`
folder is no better for this: 3.0 and older empty it at every start of any file they do not know,
with no check that the data file is from a newer version. One start of an old copy of Helium would
have deleted every page's pictures.

## Decision
- Page text is in `calendar-data.json` (`pages`, schema 9), so search, undo, backups, the workspace
  lock and Stream privacy work as they do for everything else.
- Pictures are files in **`doc-media/`** (`docmedia.rs`), a folder no older version touches. The name is
  made by Rust (`<number>.<png|jpg|gif|webp>`, the ending from the file's own first bytes).
- The text holds only that name: `<img data-file="17.png">`, no address. `sanitize(html, { pages: true })`
  is the only place that lets it through, and in a page it lets **no** other picture through.
- A picture no page uses is moved to `doc-media/.unused/` at start-up, comes back if a page needs it
  again (a restored backup), and is deleted after 60 days.
- From 3.1, `media_prune` also does nothing while the data is read-only.

## Alternatives considered
- One file per page, as Library › Code does: scales further, but undo, search, backup, privacy and the
  lock would each need a second path. Worth another look if saves pass the 100 ms budget.
- Deleting unused pictures at once: restoring yesterday's backup would show holes.

## Consequences
- A picture deleted from a page takes disk space for up to 60 days.
- A backup copy of the data file alone does not hold the pictures; "Export everything" does.
- Turning the workspace lock off **in 3.0 or older** would leave `doc-media/` sealed, because those
  versions do not know the folder. Turn the lock off in 3.1.
