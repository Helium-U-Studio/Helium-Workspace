# 024: A redraw keeps each box's scroll position and the focused control

## Context
Every section of the app is drawn by rebuilding its whole page: `renderLab`, `renderSettings`, `renderLibrary` and the rest replace the contents of `#view` (or the Widgets panel) on every change. Picking a chip in Sequence ID's checklist, which has about a hundred of them, therefore scrolled the page back to the top and left the pressed chip unfocused, so a checklist could not be filled in by eye or by keyboard. The tester hit it in Sequence ID, and it applied to every section.

## Decision
`keepPlace(redraw, root)` in `00-core.js` wraps each section's redraw. Before it runs, it records the scroll offsets of every element under `root` that is scrolled, and the focused control with its text selection. After the redraw it matches each one to its replacement by a key (`placeKey`: the nearest id, else the chain of `data-key`/`data-value` pairs, else tag, first class and position among siblings) and puts the offsets back. Focus is restored only when the redraw left it nowhere, so a dialog or a new field keeps it.

## Alternatives considered
- Updating the page in place instead of rebuilding it: correct in the long run, but it is a rewrite of every section, not a fix for a test build.
- Remembering one scroll position per section: the panels nest (a side list inside a scrolling page), and the Widgets panel holds several scrolling cards.
- Keying by element index alone: a redraw that adds or removes a row (picking a method shows its options) would then restore the wrong box.

## Consequences
- Picking anything keeps the view still, in every section; moving to another tab or section still starts at the top, because the key of the scrolled box no longer matches.
- The cost is two walks of the section's elements per redraw. On the biggest page here (the full Sequence ID checklist, about 1,500 elements) that is well under a frame.
- An element with no id and no `data-key` whose position and class both change is not matched, and that box starts at the top; nothing is lost but the scroll offset.
