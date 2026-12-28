# 080: the narrator is spoken beforehand and shipped as sound

Date: 2026-12-28 (3.8.0).

## Context
A narrator who remarks on what happens in Helium, in a calm, natural voice, offline. The speech voices of Windows are too flat for it. Natural voices need a model of 90 to 330 MB and, on a slow computer, longer to speak a line than the line lasts.

## Decision
- **The lines are written, so they are spoken once, when Helium is made**, with Kokoro-82M (Apache 2.0): ten voices, six women and four men, about 29 MB together. Two of the women (Ivy, Violet) are spoken by Pocket TTS (Kyutai, CC BY 4.0), whose rhythm is freer; it takes the sound of its voice from a sentence of Kokoro's, so no person's recording is copied. Helium contains the sounds, not the model.
- **It says nothing that belongs to the user.** No names, titles or numbers: that keeps it private, and it is also what makes it possible to speak beforehand.
- **Off until it is turned on**, and rare. What is missed is forgotten. Everything that must not be talked into silences it, also in the middle of a line.
- **Rules apart from the page** (`web/narrator.js`), with the time handed in, so that they are tested without sound and without waiting.
- **Calls** are recognised on Windows by an active session on the default microphone; Helium learns only that there is one, not whose.
- Own lines, own voices: no actor's voice and no lines of any game are imitated.

## Alternatives considered
- *A model on the user's computer*: a large download, seconds of work for each line; it could say names, which is not wanted.
- *An online voice*: against "local only".
- *The voices of Windows*: nothing to ship, but flat, and different on every computer.
- *MP3 played by the page*: the web view of some Linux systems has no decoder for it. The Rust side has one anyway.

## Consequences
- A changed line has to be spoken again (`scripts/narrator.py`); a test says so.
- The download grows by about 29 MB. More lines cost about 28 KB each and voice.
- On macOS and Linux a call in another program is not noticed.
- The program that turns spelling into sounds for the model (espeak-ng) is GPL; it is used only while making the files and is not part of Helium.
