# 052: Mission Control shows copies of the page, not live sections

Date: 2026-12-23 (3.3.2).

## Context
Mission Control shows all eight sections at once as small pictures.

## Decision
When a section is left, its markup is copied (without scripts, frames, video and temporary addresses) and kept in memory. The
picture is that copy in a sandboxed frame with the app's own style sheet, scaled down. A section not opened yet, or too large,
shows its icon and one line about it.

## Alternatives considered
- Live parts, as in split view: eight whole pages of memory for a screen looked at for a second.
- A picture taken by the system: another path on each system, and it would hold what Private covers.
- Drawing each section out of sight when Mission Control opens: sections start timers, editors and web pages when drawn.

## Consequences
- The picture is as old as the last visit. Drawings made on a canvas are missing from it.
- The copies hold the person's words, so they are dropped when Private changes and when Helium locks, and are never saved.
