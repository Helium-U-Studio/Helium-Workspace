# 074: Books that can only be read online are offered too

Date: 2026-12-26 (3.7.2). Adds to 068, which offered only books with a file.

## Context
Good collections have books anyone may read but nobody may copy, above all in medicine and the life sciences. Papers without a file are shown already and open in Library › Browser.

## Decision
- Books may come without a file (`access: "online"`). They are marked "Read online", open on their own page inside Helium, and are never downloaded. Results can be narrowed to one kind.
- Six more collections (`src-tauri/src/bookmore.rs`), all with a public interface that needs no key: OpenStax, the Wellcome Collection and the Library of Congress with files; NCBI Bookshelf, Wikibooks and the National Library of Norway to read.
- A file is offered only where the collection says anyone may keep it: Wellcome's licence has to be public domain or Creative Commons, the Library of Congress is asked for the books it scanned itself, and Norway for its public-domain books.
- NCBI Bookshelf answers with chapters. Helium shows the books they are in, each once, with books that have the words in their own title first.
- The National Library of Norway is off until it is ticked, because most of its books are in Norwegian.

## Alternatives considered
- Google Books: without a key of one's own it answers nothing at all (tried on 26 December 2026).
- Gallica: asks every visitor to prove they are not a program.
- The Directory of Open Access Books: did not answer when tried; much of it is in OAPEN already.
- The Open Textbook Library: its interface takes no search words and sends its whole list with every review.
- Books that can be borrowed from the Internet Archive: need an account, and publishers dispute the lending.

## Consequences
- A search asks up to eleven services. Each is still asked by itself, and one that fails holds up nobody.
- Reading online needs internet and happens on a site of others; Helium's notes, highlights and bookmarks are only for books with a file.
