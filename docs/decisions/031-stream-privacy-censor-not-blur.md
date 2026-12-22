# 031: Stream privacy censors; it never blurs

## Context
2.9 adds one switch that makes Helium safe to show on a stream or a shared window. The obvious way, a CSS blur over sensitive text, is not safe: blurred text can often be read back (deblurring, or matching the blur of guessed words, works well on short UI text), the real text is still in the DOM for anything that reads it (extensions, accessibility tools, a screenshot at the moment the filter is off), and a blur shows the length of what it hides.

## Decision
- While Private is on, censored content is **not rendered**: in its place goes an empty element of fixed width, drawn as an opaque bar, with the accessible name "hidden for streaming". The original text is not in the DOM, `document.title`, tooltips, aria labels or any notification payload.
- Rendering goes through a small set of helpers (`pvText` for strings, `pvNode` for elements, `pvItem` for an item's title or body) that check the switch on every call, so new content added after the switch turns on is censored from its first frame (fail closed). `document.title` is masked at its setter. Rust masks OS notifications again on its side.
- Turning Private on is instant and needs no confirmation; turning it off asks first, because the owner may be live. The switch is kept in `privacy.json` beside the data file (not in the data file) so it holds before the data loads, on the lock screen, and after a restart. If that file exists but cannot be read, Private starts on.
- Watch tabs and other Helium windows are native surfaces above the page, so they are hidden for real (the webview or window is hidden and muted), never covered by a page element drawn over them.
- A Node test fails when a password or secret field in `web/src` is not created through the secret-field registry, so a new secret field cannot slip past.

## Alternatives considered
- Blur or `filter`/`backdrop-filter`: leaks length and content, as above.
- Rendering normally and removing text with a MutationObserver: the text exists for at least one task turn, and assistive tech or a capture can see it.
- Replacing text with a run of characters (`•••••`): fine visually, but the run length would show the length unless fixed, and a fixed run read aloud is noise. The empty fixed-width element with one accessible name is both.

## Consequences
- Every render path that shows a title, body, name, email address, file path or secret has to use the helpers. The in-app test visits every section with seeded secrets to catch the ones that do not.
- Toasts show "Notification" while Private is on unless their wording is marked safe, so some feedback is less specific while streaming.
- Helium cannot censor other programs. When the whole screen is shared, other apps' notifications and windows show; the UI says so plainly and suggests sharing only the Helium window, or Focus Assist.
