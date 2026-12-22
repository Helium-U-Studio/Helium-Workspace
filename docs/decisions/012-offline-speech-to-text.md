# 012: Offline speech-to-text with whisper.cpp

## Context
Stage 4 asks for offline speech-to-text. It must work with no internet, on Windows and macOS,
from the microphone and from voice notes, without keeping a large model in memory.

## Decision
- whisper.cpp 1.8.3 through `whisper-rs` 0.16 (Unlicense; whisper.cpp MIT), built from source.
- The English `base.en` model (142 MiB), downloaded once on request, checked against the SHA-1 in
  whisper.cpp's models/README.md; or a model file the user picks; or one shipped beside the app.
- The page decodes and resamples sound (Web Audio) and sends 16 kHz samples; Rust only runs the
  model. The model is loaded per job.
- `whisper-rs-sys` is vendored with three MinGW build fixes; its unsafe abort helper is replaced
  by a plain C callback.

## Alternatives considered
- Windows' built-in speech recognition (WinRT): free-form dictation uses an online service;
  offline it only takes fixed phrases. macOS's on-device recogniser differs again.
- Vosk: smaller models, clearly lower accuracy, and a separate native library per platform.
- Candle (pure Rust Whisper): no C++ toolchain, but a much larger dependency tree and slower on CPU.
- A quantised model (57 MB): no checksum is published for it in whisper.cpp's repository, so the
  download could not be checked against an official value.

## Consequences
- Building needs CMake, a C++ compiler and libclang; the first build takes about a minute more.
- The Windows exe grows by about 3 MB (whisper.cpp and ggml); the model is not in the zip unless
  shipped beside the exe in `speech/`.
- CPUs without AVX2 get a message instead of speech-to-text.
