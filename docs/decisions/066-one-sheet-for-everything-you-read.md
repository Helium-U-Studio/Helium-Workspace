# 066: One sheet for everything that is read

Date: 2026-12-25 (3.7.0). Adds to 042.

## Context
A documentation page, a Library document, a Markdown file, a text file and a book were five screens with five looks. None of them had a cover, contents or a place to stop reading, and each had its own small Markdown reader.

## Decision
- One sheet (`05c-paper.js`, `paper.css`): cover, icon, title, facts, contents, bookmarks, "Aa", only-the-page. Editors and readers put their text into it.
- How documents look is one choice for all of them (`settings.prefs.docLook`), not one for each.
- What can be decided without a page is in pure modules with tests: `web/paper.js` (covers, icons, bookmarks), `web/markdown.js` (one Markdown reader for files, reports and Quick Look).
- A bookmark remembers the first words of its paragraph as well as its number, and goes to the nearest paragraph that begins so.
- A coloured box is a `blockquote` with `data-kind`. Where that is not understood it is a quote.

## Alternatives considered
- A block editor library: a new storage format, a migration of every page, and several hundred KB.
- A bookmark as an element inside the text: it would be copied, exported and shared with the text.

## Consequences
- A change to the sheet changes every place where something is read; the in-app tests for pages, documents and books all go through it.
- When a paragraph with a bookmark is rewritten from its first word, the ribbon falls back to the paragraph's number and can be off by what was added above it.
