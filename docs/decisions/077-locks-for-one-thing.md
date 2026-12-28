# 077: a lock for one thing takes it out of Helium's data until it is opened

Date: 2026-12-28 (3.8.0). Adds to 013 (workspace lock) and 011 (vault), which stay as they are.

## Context
Someone else may use the computer, or look over a shoulder, while Helium is open. The workspace lock closes everything; the Vault holds only files; Private covers names on the screen but encrypts nothing. Wanted: a password for one calendar category, one project, one paper, each its own, and to choose for each whether others see that it exists.

## Decision
- **While something is locked, it is not in the page's data at all.** `Boxes.take` (`web/boxes.js`) cuts it out whole, with everything that belongs to it (a project's boards, cards, pages; a category's events). What is left in the data is a *box*: its sealed contents, and its name only if you want it to show. So no view, search, share, export, undo or assistant has to remember to hide it: there is nothing to show.
- **While it is open it is in the data like anything else, but never written like that.** Every write of the data file goes through `boxDoc`, which takes it out again, and waits for `boxSealAll`, which seals what changed.
- **A key for each lock, made at random, in Rust only** (`boxes.rs`). It is wrapped twice, by the password and by the recovery key, each through Argon2id, as in 011. AES-256-GCM, with the lock's id and the kind of content in the additional data, so that a sealed part cannot be moved to another lock.
- **Its files are sealed with the same key** (`HWBOX1`, `lockfiles.rs`) and get names that say nothing. The names before are inside the sealed contents. Tidying up at the start leaves files of a lock alone, whether or not something seems to use them.
- **Older copies are cleaned on request** (on by default): it is taken out of the backups and the sealed contents put in its place. The search index is thrown away and made anew, because a deleted row can stay readable in its file.
- **Undo starts afresh** when something is opened or locked.
- **A hidden lock is never hinted at**: no count, no padlock. Reminders ring without words, and only if you ask for it.

## Alternatives considered
- *Only hiding it in the page*, with the password asked before showing: the data file, the index and the backups would still hold it in plain text, and every new view would be a new hole.
- *One password for all locks*: simpler, but who knows one would know all; the wish was one for each.
- *Moving it into the Vault*: the Vault knows files, not events or boards.

## Consequences
- Without the password and the recovery key it is gone, also for its owner.
- With a hidden lock one has to remember that it exists. The only general sign is the row "Open something hidden…".
- What was copied out before (an export, a share file, a synced folder's own history, the disk's freed blocks) is beyond Helium's reach.
- A backup from before a changed password still opens with the old one.
- A new place that writes data to the disk or gives it away must ask `boxHas(id)`. While building this, the readable reminder list of the workspace lock was found to be such a place.
- An older Helium opens the file read-only (schema 10).
