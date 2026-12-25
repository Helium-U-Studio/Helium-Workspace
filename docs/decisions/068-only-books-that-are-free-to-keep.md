# 068: Library › Online › Books offers only books that are free to keep

Date: 2026-12-25 (3.7.0).

## Context
Books were mixed in with papers in the online library, two of the sources had some, and both were lists of records rather than something to look through.

## Decision
- A page of its own with five collections (`src-tauri/src/books.rs`): Project Gutenberg, the Internet Archive, Open Library, OAPEN and Wikisource. No key or account is needed for any of them.
- Only what may be kept is asked for and shown. From the Internet Archive, where anyone can upload, that means: in a collection scanned by libraries, printed before 1930, not restricted, not for lending. The year is looked at again in the answer.
- Each collection is asked by itself and shown as it answers. One that fails is named and does not hold up the rest.
- Gutenberg is asked through Gutendex, which is made for programs. Only when that does not answer within 8 seconds is Gutenberg's own catalogue for reading apps used, and Gutendex is then left alone for 10 minutes.
- Covers are drawn from the title. No picture is fetched, so no further site learns what was looked for, and the content policy stays closed to outside pictures.

## Alternatives considered
- Shadow libraries: refused. They hold books that are not free.
- Standard Ebooks: its full catalogue feed is for members. Its books can be opened in Library › Browser.
- Reading in the collection's own web page: needs internet, and the place, notes and bookmarks would not be Helium's.

## Consequences
- "Before 1930" follows the law of the USA. In other countries a book can still be in copyright; the page says so.
- These services change without notice. The parsers are tested with samples and a failure is shown by name.
