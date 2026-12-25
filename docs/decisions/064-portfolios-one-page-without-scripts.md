# 064: Portfolios are a section of their own, and are shared as one page without scripts

Date: 2026-12-25 (3.6.0).

## Context
People want to collect what they made and did, several times over: one portfolio for each job, course or client. It has to look good on
the screen, be shown to someone, and leave Helium.

## Decision
- A section, not a kind of document: entries have dates, hours, skills and pictures of their own, so they can be sorted, counted, filtered and moved.
- One shape for all kinds. "Work", "Evidence" and "Blank" only differ in the parts they start with.
- Shared as one HTML file: pictures inside it as data URLs, its style in it, no script and nothing loaded from elsewhere. The words pass the same `sanitize` as everywhere; addresses must be http, https or mailto.
- Entries can be marked "Only for you". They are left out of the page, the print, the document and the full-window view.
- Optional in the data file; the schema stays 9.

## Alternatives considered
- Publishing it on the web from Helium: needs an account and a server, and goes against "local only". The file can be put on any host.
- A folder with a page and its pictures: smaller, but loses its pictures when only the page is sent.
- Entries that point at projects and events: they would change or go with those. An entry is its own copy of the words.

## Consequences
- A page with many pictures is large: pictures are made at most 1600 px wide, a video or sound over 20 MB is left out, and 80 MB is the most.
- An older Helium drops the portfolios when it saves.
