# 035: The streaming hide-list: not drawn, kept in the data file, asked at draw time

Date: 2026-12-19 (3.0.0-alpha.1)

## Context

Stream privacy (decision 031) covers Sensitive items with a bar. The owner wants more: things
they name in advance (a Life Notes topic called "Passwords", a board, a category, anything with
"bank" in its title) must not appear at all while they stream: a bar still says "something is
here", and a topic's name can itself be the secret.

## Decision

- A hide-list in `settings.prefs.streamHide`: ids (items and containers), Library shelf names,
  and words. While Private is on, render code leaves these out entirely: rows, counts, totals,
  menus that list them ("Move to …"), Ctrl+K, the Desktop, the graph, the year review.
- **Render code asks; data code does not.** `pvGone*` and the `v*()` lists (00b-privacy.js) are
  used only where things are drawn. Saving, undo, reminders, the search index, export and sharing
  see everything, so nothing is lost, skipped or re-ordered, and a reminder for a hidden event
  still fires (as "Notification", or held).
- A container hides what is in it: category → its events; workspace → boards → cards; topic →
  posts; bookcase → shelves → items; collection → sites; folder → icons; deck → cards.
- Word rules match at the start of a word, any case, in titles, names, tags, and the text of
  sticky notes, Life Notes and written documents.
- The list lives in the data file (sealed by the workspace lock), not `privacy.json`, which is
  plain text so the app can fail closed before the data is read: the words would give things away.
  The words are not shown in Settings while Private is on.
- Panels of other sections stay in the page while hidden; they are emptied whenever Private
  changes, so nothing drawn before the switch is left in the page.
- Taking something off the list while Private is on asks first.

## Alternatives considered

- *Reuse Sensitive (a bar):* shows that something exists, and how many.
- *Filter the data itself while Private is on* (remove from `state`): anything saved meanwhile
  would write the data without the hidden things. Rejected outright.
- *A field on each item (`streamHide: true`):* containers and word rules would still need a list,
  and a share file or export would carry the mark. One list is simpler to review and clear.
- *Substring word match:* "bank" would hide "embankment"; start-of-word is predictable.

## Consequences

- Every new place that draws a list must use the `v*()` lists or `pvGone*`. The in-app check
  "Streaming hide-list" seeds one of each kind and fails if any seed word is anywhere in the page
  in any section, tab, view or search; new sections must be added to its walk.
- Watch: a hidden site's page is hidden and muted like a covered one.
- Files inside a project folder, the Code tab's files, PDFs' text and web pages in Watch are not
  scanned for words: only what Helium itself lists.
