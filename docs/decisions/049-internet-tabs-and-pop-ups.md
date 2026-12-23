# 049: A pop-up never replaces the page, and web pages open inside Helium

Date: 2026-12-23 (3.3.1). Replaces the parts of 025 about new windows and downloads. The section is called Internet on screen from this version; the code and the saved data keep the name watch.

## Context
Decision 025 kept everything in one tab: a link or `window.open` that asked for a new window was loaded in the tab itself.
An advert's pop-up therefore replaced the page someone was using, often with an address that does not answer. "View in
Library" opened a separate window. Downloads were refused.

## Decision
- A new window is always refused in Rust and reported to the page. A link the person clicked opens in a new tab. The rest
  are pop-ups: blocked, and said so, with a choice for each site to open them in tabs instead.
- Only the top page of a tab may send signals by starting a navigation. Frames post their keys to it.
- Tabs opened this way are kept in memory only. A page is saved as a site when the person asks.
- "View in Library" and web searches with "Show results here" open in these tabs. The reader window is gone.
- PDF, EPUB and text files go into the Library, checked by kind, through a folder of Helium's own. Everything else is still
  refused.

## Alternatives considered
- Real pop-up windows: an advert could cover the screen, and each is another window to lose.
- A list of advert addresses to block: it needs updating for ever, and breaks sites.
- Saving every file: programs and archives from any page, into a folder nobody asked for.

## Consequences
- A sign-in that needs its pop-up to talk back to the page does not finish in a tab.
- A site can still fake a clicked link by using the signal address on purpose. It would gain one tab.
