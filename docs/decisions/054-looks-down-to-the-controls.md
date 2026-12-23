# 054: Glass and Water change every surface, from one style sheet

Date: 2026-12-23 (3.4.0). Replaces two parts of 051: pages staying solid, and the ripples.

## Context
In 3.3.2 only the bars, dialogs and Desktop cards changed. The owner could not tell the looks apart inside a window, wants every
menu and nested window changed too, and does not like the ripples.

## Decision
- `web/looks.css`, after `styles.css`, holds every rule of the two looks. It groups surfaces (window, pop-up, button, field,
  switch, row, card…) and gives each group its shape once per look.
- **Glass** follows macOS: frost, rounded rectangles, solid accent selection. **Water** follows iOS: clear capsules, a bright
  rim with a dark edge, a bubble around what is selected, a switch whose knob becomes a lens while held.
- Every section lies on one sheet of the wall. Text stands on a tint strong enough to read; How clear sets it.
- `test/looks.test.js` reads `styles.css` and fails when a surface is in no group, so a new dialog cannot be forgotten.
- The ripples are gone. Water moves only when something in it moves.
- The look `current` keeps its stored name and is shown as **Helium**.

## Alternatives considered
- A separate copy of the style sheet per look: three places to change for every new button.
- Rewriting `styles.css` on variables only: a change to all 3,000 lines, with the Helium look at risk.
- Real refraction on every small control: a canvas pane or an SVG filter each; too slow, and Chromium only.

## Consequences
- A new surface must be added to a group, or the test fails.
- Small controls in Water have a drawn rim; only what lies directly on the wall bends the background.
- See-through costs graphics work. "How clear: Frosted", high contrast and "reduce transparency" are the ways out.
