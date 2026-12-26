# 076: Office draws only what changed, and does the rest in the pauses

Date: 2026-12-26 (3.7.4). Adds to 075, which stays as it is.

## Context
In 3.7.3 Office was right but not smooth. Measured in the editors as they come: for each key in a document the pages near the one in sight were drawn anew (up to 400 ms of work on a slow machine), then the whole ribbon was brought up to date, twice. Slides made their ribbon anew, galleries and all, for each step of a drag. A workbook was packed in one go. And around them, Helium saved in the middle of typing, wrote all of its own data after each save, and went on drawing the living background under the file.

## Decision
- **Pages are patched** (`patchPage`, `office/src/calm.mjs`). The layout is still worked out by the editor; only the drawing is ours, and it falls back to the editor's own full drawing for everything it does not know.
- **The ribbon waits for a pause** (`calm`), except after a press of the mouse. The caret, selection, page, cell and box do not.
- **A letter's layout starts at once** when the last layout was quick. Before, it waited 32 ms each time.
- **Workbooks are packed by the web view**, in pieces (`office/src/pack.mjs`).
- **Saving waits for a pause** of a third of a second, for ten seconds at most.
- **Helium's own data is written later**, and the background rests under an open file.
- These are 18 more mends in `office/build.mjs` (25 in all), looked for word by word like the others. The new code is ours and is not in the packages.
- **The check is built in**: `HELIUM_OFFICE_CHECK=1` makes editors that draw every patched page in full as well and compare the two. `test/office-pages/run.py` edits real documents at random with them.

## Alternatives considered
- Reporting it to the packages and waiting: worth doing, but the next version may take long and change other things too.
- A longer wait before each layout: fewer stops, but every letter late.
- `content-visibility` for pages out of sight: it made typing no faster than the patching does, and scrolling late.
- Laying out in a worker: the layout measures text with the page's own fonts, and every key would copy the whole document there and back.

## Consequences
- After a crash up to ten seconds of writing can be lost instead of five, but only if there was no pause at all in that time.
- The state of a button of the ribbon can be 0.14 s old while you move by keys.
- A new version of the editors needs the 25 mends looked at, and `test/office-pages` run.
- A document with sections that go on in the same page is still laid out whole for each key by the editor (about 26 ms on the test machine for ten pages). That is what is left.
