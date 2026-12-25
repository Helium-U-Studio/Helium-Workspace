# 073: On Windows Helium makes the speech of Read aloud itself

Date: 2026-12-25 (3.7.1).

## Context
The web view's `speechSynthesis` plays past Helium, straight to the sound card, through Windows' older engine. On some computers it sounded hollow, as in
a large room, and pause and cancel did nothing.

## Decision
- `aloud.rs` lets Windows' newer engine (`Windows.Media.SpeechSynthesis`) make each sentence into a WAV. The page plays it as a sound of its own, so pause, stop and speed are ours.
- Only voices that are installed. No text leaves the computer.
- The sentence being read and the next are kept, nothing else.
- When it fails, and on macOS and Linux, the web view speaks as before.

## Alternatives considered
- A speech model of our own: 50 MB and more for each language.
- An online voice: needs internet and sends the text away.

## Consequences
- One more feature of the `windows` crate, no new crate.
- The voices are called as Windows calls them; a voice chosen before 3.7.1 is found again by its first name.
