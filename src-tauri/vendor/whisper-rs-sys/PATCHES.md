# Helium's changes to whisper-rs-sys 0.15.0

Upstream: crates.io `whisper-rs-sys` 0.15.0 (whisper.cpp 1.8.3), Unlicense / MIT. Vendored only so
that the Windows build can be made on Linux with MinGW-w64. Each change is marked "Helium patch N".

1. `build.rs`: on `windows-gnu` the C++ runtime is linked statically (`static=stdc++`, after whisper
   and ggml), because Windows has no `libstdc++-6.dll`.
2. `build.rs`: the Windows settings ask about the *target*, not the machine building it
   (`cfg!(target_os)` in a build script is the host), and `/utf-8` goes to MSVC only.
3. `whisper.cpp/ggml/CMakeLists.txt`: MinGW keeps the `lib` prefix on static libraries, the name
   rustc looks for.

The header shim for MinGW 13 is separate: `src-tauri/build-support/mingw-shim.h`.

These were written again on 21 Dec 2026 for 3.1: the source zip of 3.0.1-alpha.6 had lost this
folder. To check: download the crate and `diff -r` it against this folder.
