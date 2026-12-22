# Offline speech-to-text (2.6.0-alpha.1)

Speak and the words are typed in; or turn a voice note into text. Everything runs on this
computer with whisper.cpp; only getting the model (once, if you choose to) needs internet.

## Requirements

| # | Story | Acceptance (Given / When / Then) | Tier |
|---|---|---|---|
| S1 | Get the model | Given no model, when I press Settings › Speech to text › Get it, then the English model (142 MiB) is downloaded with progress, checked against its published SHA-1, and kept; Stop cancels and leaves nothing behind | Must |
| S2 | Dictate | Given a document or Life Note, when I press 🎙 Dictate, speak and press it again, then the words are typed where the cursor was | Must |
| S3 | Transcribe a voice note | Given a Life Note with a voice note, when I press Transcribe, then the words are added to the end of the note | Must |
| S4 | Widgets card | Speak, then Copy or New Life Note | Should |
| S5 | My own model | Use a whisper.cpp `.bin` file I have (e.g. multilingual); it replaces the current one | Should |
| S6 | Clear failures | No model, an old processor, a silent microphone, unreadable sound or a 30-minute limit each give a plain message; the buttons never stay stuck | Must |

Non-functional: nothing leaves the computer while transcribing; the model is loaded for each job
and dropped afterwards (about 250 MB of memory only while working); one job at a time; up to
30 minutes of sound per job; roughly real time or faster on a 4-core laptop (Reasoned, from
whisper.cpp's published figures for base.en; not measured on Windows here).

## Design

```mermaid
sequenceDiagram
  participant P as Page (42-speech.js)
  participant W as Web view audio
  participant R as stt.rs
  participant X as whisper.cpp
  P->>W: record (startVoice) or fetch a voice note
  W-->>P: decodeAudioData at 16 kHz (OfflineAudioContext), mixed to mono
  P->>R: stt_transcribe(f32 samples, raw IPC body)
  R->>R: check CPU, size, values; find the model
  R->>X: load model, full(samples), with a stop flag
  X-->>R: segments
  R-->>P: plain text (silence labels removed)
  P->>P: type at the saved cursor / add to the note / show in the card
```

```mermaid
stateDiagram-v2
  [*] --> NoModel
  NoModel --> Downloading: Get it
  Downloading --> Ready: checksum matches
  Downloading --> NoModel: Stop / error / checksum mismatch (part file removed)
  NoModel --> Ready: Use a model file I have
  Ready --> Working: Dictate stop / Transcribe / Speak stop
  Working --> Ready: words / no words / error / Stop
  Ready --> NoModel: Remove
```

- The model is found in `<data>/speech/` (the user's own) first, then in a `speech/` folder in
  the app's resources or beside the exe (a model shipped with the app).
- `stt_transcribe` takes little-endian f32 samples as a raw IPC body: no JSON for millions of
  numbers. Values that are not finite become 0; values are clamped to -1..1.
- The stop flag is read by a plain C callback (`should_stop`). whisper-rs 0.16's
  `set_abort_callback_safe` reads its boxed closure as the wrong type (undefined behaviour: it
  stopped jobs at random in debug builds) and never frees it, so it is not used.
- whisper.cpp is built for AVX2/FMA/F16C/BMI2 (`GGML_NATIVE=OFF`), not the build machine's CPU;
  `stt::cpu_ok()` checks those before any whisper code runs and says so plainly otherwise.

## Building

- Windows from Linux: `scripts/build-windows.sh` sets the whisper.cpp options, the MinGW header
  fix (`src-tauri/build-support/mingw-shim.h`) and Windows bindings. `whisper-rs-sys` comes from
  `src-tauri/vendor/whisper-rs-sys`, patched for MinGW (see its PATCHES.md). The exe links only
  Windows' own DLLs (checked with objdump).
- GitHub Actions (Mac, and Windows with MSVC): `GGML_NATIVE=OFF` in the workflow.
- Building needs CMake and a C++ compiler; bindgen needs libclang (Xcode has it on a Mac).

## Limits

- The offered model is English only (`base.en`). Other languages need a multilingual model,
  added with "Use a model file I have".
- The model download needs huggingface.co; when it is blocked, use a model file instead.
- Sound in the web view's own formats only (WebM/Opus, MP4/AAC, WAV, MP3, Ogg); WebKitGTK on
  Linux may not decode WebM recordings.
- Processors without AVX2 (before 2013) cannot use it.
