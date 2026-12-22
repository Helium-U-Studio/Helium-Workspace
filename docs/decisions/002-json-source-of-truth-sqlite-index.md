# 002: JSON stays the source of truth; search uses a derived SQLite FTS5 index

**Context.** Global search needs full-text indexing. All data lives in one JSON file.
**Decision.** Keep the JSON file authoritative. Add `index.sqlite` (FTS5) as a cache that is rebuilt from the JSON and `library/.text/` whenever it is missing, stale or damaged.
**Alternatives.** Move all data into SQLite (needs a migration and a rewrite of save, load and undo).
**Consequences.** No data migration; an index failure never loses data. Text is stored twice. Whole-file saves remain, which will need revisiting for very large data sets. Status: accepted, not yet built.
