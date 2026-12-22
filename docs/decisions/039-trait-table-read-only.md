# 039 — The trait table is read-only until editing is switched on

Date: 2026-12-20. Status: accepted. Version: 3.0.1-alpha.5.

## Context

Lab › Trait table holds what Helium knows about each genus — Gram stain, shape, catalase, oxidase,
intrinsic resistance and the rest — and Sequence ID scores the user's ticked observations against
it. 3.0.1 made every value editable so the user could correct a built-in or add a genus of their
own.

That made it a reference table whose values changed on a single click, with no step in between.
A stray click on a chip while reading the table silently changed what Sequence ID would then score
against, and nothing on the page said it had happened. The table is consulted far more often than
it is edited, so the common case was the dangerous one.

## Decision

The table opens **read-only**. A switch at the top, "Enable editing", turns editing on for that
session only; it is off again next launch. While it is off:

- every chip is disabled, and its tooltip says to press Enable editing
- "Not known" is hidden and "Variable" is disabled, since neither is a value to set by accident
- the note box is read-only, and the per-genus reset button is hidden
- "+ Genus" and "Import" are hidden; **Export is always there**, because reading out what you have
  is not a change

A right-click menu on the table offers Enable/Stop editing, "Reset everything to the built-in
values" and "Export my changes…". The reset carries its own Undo in its toast, because the app's
`snapshot()` covers `state.events` and the rest of the document but not `state.settings`, where the
user's trait entries live.

The switch is **per session, not saved**. A saved switch would be a setting to migrate, and more to
the point the safe state is the one the table should be in whenever it is opened without a reason.

## Alternatives considered

- **A confirmation on each change.** Rejected: editing a genus means setting eight or ten values,
  and a prompt each time makes the editing case unbearable to protect the reading case.
- **An undo for each chip.** The app's undo does not reach `state.settings`, and extending it there
  is a change to the save and undo machinery for one page. Rejected for now; the per-genus reset
  and the whole-table reset cover the same ground.
- **Saving the switch.** Rejected, as above.

## Consequences

- The e2e check that exercises editing (3.0.1) had to press the switch first. It did not, and
  failed on the build with this change, which is how the need was found. It now presses it.
- Nothing about the data file changed: the switch is in memory only. Schema version stays 8.
- The reset's Undo lives only in the toast. Once the toast has gone, the built-in values stand, and
  any user entries that were there are gone. The toast says so.
