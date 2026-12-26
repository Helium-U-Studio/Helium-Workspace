# 075: Office is built on three ready-made editors, in frames of their own

Date: 2026-12-26 (3.7.3).

## Context
Helium should replace Word, PowerPoint and Excel for its user: real .docx, .pptx and .xlsx files, a ribbon, tracked changes, slides, presenting. Writing three such editors anew would take years. Helium is MIT, offline, and shows files from others under a strict policy.

## Decision
- **Documents**: `docx-vanilla-viewer` 2.13.0. **Slides**: `pptx-vanilla-viewer` 4.25.0. **Spreadsheets**: `xlsx-vanilla-viewer` 2.6.0. All are Apache-2.0, by the same author, on the same core (`ooxml-core`, `ooxml-ui` 3.5.0), so the ribbon is the same in all.
- They are bundled once, by `office/build.mjs`, into `web/vendor/office/` (1,500 small files, 33 MB, about 12 MB packed), which is kept in the repository. Building Helium needs none of the packages.
- **Left out of the bundle**: running macros, the add-in runtime, the AI panel, working together over a server, 3D models. Asking for one says so; nothing falls back to the network.
- **Seven small mends** are made while bundling, each looked for word by word: an empty title shows its hint, can be clicked, and leaves no empty paragraph behind; a new slide takes over the bullets of its layout (two places) and has a layout. A build stops when one no longer fits. That one click starts writing in a box, as in PowerPoint, is Helium's own (`writeAtOnce` in `slides.mjs`). The seventh lets the spreadsheet editor print through Helium.
- **One file, one frame** (`office.html`). The editor's keys, styles, listeners and memory stay in it, and removing the frame lets all of it go. Everything that knows the inside of an editor is in `office/src/word.mjs`, `slides.mjs` and `cells.mjs`.
- **New files and conversions** are written by Helium itself (`web/ooxml.js`), without a package.
- **Citations** are fields that carry their sources (`ADDIN HELIUM_CITE {…}`), as other reference managers do. Word leaves them alone and shows the text. **Graphs** are pictures whose title (slides: name) says where they are from.
- **Saving** is in Rust (`office.rs`): sizes checked, one step, refused when another program wrote the file, the original of a foreign file kept once as `original-<file>` in the Library's folder.
- **The second screen** is a window without any capability. It gets the deck through the browser's own storage and channel.

## Alternatives considered
- `open-docx-editor` 0.9.4 (MIT): as true to the file, but it cannot insert equations, charts, captions or cross-references, asks a server for fonts unless told not to, and leaves listeners behind. It is the fallback.
- SuperDoc, ONLYOFFICE, Euro-Office: AGPL, which would make Helium AGPL.
- Univer for spreadsheets (Apache-2.0): its core cannot open or save .xlsx, that part is sold apart.
- Growing Helium's own Sheets into Excel: it has 52 columns, no formats and no charts in the cells. It stays for graphs, statistics and R, and both hand sheets to each other.
- LibreOffice as WebAssembly: tens of MB more, and its own screens.
- Helium's own rich text with a Word export: no pages, headers, footnotes or tracked changes, and files from others would lose what it does not know.

## Consequences
- The editors are young (first published in October and July 2026) and kept by one person. The versions are fixed, the bundle is ours to keep, and only three files know them.
- A Word file that is changed and saved keeps every part Helium does not know; only the text and the date of change are written anew. A PowerPoint file has most parts written anew, with nothing lost in what was tested.
- Page breaks are the editor's own and can differ from Word's by a line. SmartArt from others is shown nearly, not exactly.
- Every update of the editors needs `test/ooxml.test.js`, the in-app Office tests and a look at both.
