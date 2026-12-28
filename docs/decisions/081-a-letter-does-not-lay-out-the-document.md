# 081: A letter does not lay the document out again

Date: 2026-12-28 (3.8.1). Adds to 075 and 076, which stay as they are.

## Context
Decision 076 left one thing: a document whose sections go on in the same page, such as a paper in two columns, was laid out whole for each key (about 24 ms of 42 on the test machine), because the editor's incremental layout refuses such documents. Measuring again showed more: a paragraph with one changed line was drawn whole, each step of scrolling placed the caret and the labels anew, an Enter looked for footnotes in every line of every paragraph after it, and dragging on a slide made the editor look through all its panels with each move because it writes the same words again.

## Decision
- **The shape of a paragraph decides.** Most letters change neither the number of lines nor their heights. Then the last layout is taken with the new lines in it (`office/src/shape.mjs`), also inside tables. The paragraph is laid out by the editor's own function, before and after; nothing is worked out by us.
- **When in doubt, the editor's own way.** The old lines have to be found on the page as they are. Every property we do not know has to be equal.
- **Lines, not paragraphs, are drawn** (`patchLines`).
- **Work that changes nothing is left out**: in scrolling, after an Enter, and in dragging.
- **An editor is read before it is needed**: one empty frame, for the kind of file that is pointed at.
- **The check grew.** The check build now also lays out in full after each change and compares, both the shortcut and the editor's own incremental way. That found a fault in the package: after a page break inside a paragraph, the next page was taken for the paragraph's first one, and some changes then showed the paragraph twice. Mended.

## Alternatives considered
- Teaching the editor's incremental layout about such sections: hundreds of lines in a package that changes, and it would still lay out from the paragraph to the end of the page.
- Laying out in a worker: see 076.
- Handing cells of a workbook that scroll out of sight directly to those that scroll in: built, measured, and taken out again. It gained half a millisecond of seventeen.
- Keeping a frame ready for each kind: three times the memory for something that is used once.

## Consequences
- 38 mends in `office/build.mjs`. A new version of the editors needs them looked at, and `test/office-pages` run.
- The spare frame takes memory for up to two minutes while the list of files is open.
- An Enter still moves everything after it, and costs the most of all keys in a long document. Scrolling still asks the web view which line the pointer is on; both are the editor's.
