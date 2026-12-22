# 005: The search indexer diffs the whole saved document

Date: 2026-12-16. Refines 002 (which chose a derived SQLite index).

## Context
The Stage 1 design had the page send "changed ids" with each save so the indexer could update
only those rows. The page saves from about a hundred places, undo replaces all state at once,
and restore and import replace the file from the Rust side.

## Decision
`save_data` hands the indexer the complete document it just wrote. The indexer computes a
stable hash (FNV-1a) of each item's searchable text, compares it with the hash stored in the
index, and rewrites only rows whose hash changed; ids no longer present are deleted. The
hand-off is a one-slot mutex plus a capacity-1 channel: a burst of saves leaves one snapshot.

## Alternatives considered
- **Changed ids from the page.** Less work per save, but every mutation site must report
  correctly forever; one missed site means silently stale results. Undo, restore and import
  would each need their own "everything changed" path.
- **Re-read the data file from disk on each wake-up.** No clone of the document, but a second
  JSON parse per save and a race with the next write.

## Consequences
- No bookkeeping in the page; undo, restore and import are indexed with no extra code.
- Cost: one clone of the document per save and a hash pass over every item. Measured at
  10,000 items in a release build: 13 ms for an unchanged re-sync, 108 ms to build from empty,
  7 ms for the slowest of five queries. Debug build: 51 ms, 398 ms, 25 ms.
- Library file text is read only for new or changed library items, since the hash for those
  uses file name and size instead of content.
- Memory: at most one extra copy of the document, held until the indexer picks it up.
