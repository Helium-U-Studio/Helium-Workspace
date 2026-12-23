# 050: Split view runs each part as the same page in a frame

Date: 2026-12-23 (3.3.1).

## Context
Up to four sections had to be usable at once inside the one window. The front end is one page with one `state`, one
`#view`, and hundreds of elements found by id.

## Decision
- Each part is `index.html#pane=<id>` in a frame of the same origin. The outer page (the host) owns the data, the file, undo,
  reminders, timers, music and the assistants. A part shares the host's data by reference and hands every change back.
- A part has no Tauri bridge of its own: it uses the host's.
- When a part closes, it is stopped, its frame is removed, and the shared data is copied into the host's own objects.
- `frame-src` in the content security policy gains `'self'` and nothing else.

## Alternatives considered
- Rewriting every section to draw into any box: the cleanest in the end, but it touches nearly every file, for one feature.
- Separate windows: the owner asked for one window; and two pages each saving the file would overwrite each other.
- Separate webviews inside the window: no shared memory, so the whole data would be sent across for every change.

## Consequences
- Four parts cost about four pages of memory.
- New code must keep to the rule: what rings, polls, plays or listens for the whole app goes in `wireWindow()`, and what a
  part needs from the window goes through `paneAsk`.
- If two parts replace the same list in the same moment, the later one wins. Changes are made and saved in one go, so this
  needs two changes inside one event.
- Internet can be in one part at a time.
