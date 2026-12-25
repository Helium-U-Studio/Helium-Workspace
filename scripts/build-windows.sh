#!/bin/sh
# Builds the Windows installer and exe on Linux with MinGW-w64 (x86_64-pc-windows-gnu), signed
# with the Helium U Studios certificate (scripts/sign-helium.sh). Run from the project folder.
# See docs/TESTING.md › Release checklist.
#
# whisper.cpp (offline speech-to-text) needs these settings for a build that runs on other PCs:
#   GGML_NATIVE=OFF and the AVX2 set: not this machine's CPU (AVX2 = Intel 2013+, AMD 2015+;
#     stt.rs checks the CPU before using it)
#   the header fix for MinGW 13 (src-tauri/build-support/mingw-shim.h)
#   bindings generated for Windows by bindgen's clang, against the MinGW headers
set -e
# 2.9 item 25: the Luau language server the installer ships (pinned, checksum checked)
sh scripts/fetch-luau-lsp.sh windows
# 3.6: webR, the R that Lab › R runs without anything installed (pinned, checksum checked)
node scripts/fetch-webr.mjs
# 3.0: helium-mcp, the program Claude starts to reach Helium (decision 036)
sh scripts/build-mcp-helper.sh windows
# -Zbuild-std builds Windows' standard library from the rust-src component, so the prebuilt
# x86_64-pc-windows-gnu target is not needed. Tauri's CLI still refuses to start unless
# `rustup target list` marks that target "(installed)", so when it is not installed a stand-in
# `rustup`, first on PATH for this build only, marks it and passes everything else to the real
# one. rust-src must match the compiler exactly (docs/TESTING.md › Release checklist).
export RUSTC_BOOTSTRAP=1
if ! rustup target list --installed | grep -qx x86_64-pc-windows-gnu; then
  SHIM=$(mktemp -d)
  trap 'rm -rf "$SHIM"' EXIT
  REAL=$(command -v rustup)
  printf '%s\n' '#!/bin/sh' \
    "if [ \"\$1 \$2\" = 'target list' ]; then \"$REAL\" \"\$@\" | sed 's/^x86_64-pc-windows-gnu\$/x86_64-pc-windows-gnu (installed)/'; exit 0; fi" \
    "exec \"$REAL\" \"\$@\"" > "$SHIM/rustup"
  chmod +x "$SHIM/rustup"
  export PATH="$SHIM:$PATH"
fi
export GGML_NATIVE=OFF GGML_AVX=ON GGML_AVX2=ON GGML_FMA=ON GGML_F16C=ON GGML_BMI2=ON GGML_SSE42=ON
export CC_x86_64_pc_windows_gnu=x86_64-w64-mingw32-gcc CXX_x86_64_pc_windows_gnu=x86_64-w64-mingw32-g++ AR_x86_64_pc_windows_gnu=x86_64-w64-mingw32-ar
export CFLAGS_x86_64_pc_windows_gnu="-include $(pwd)/src-tauri/build-support/mingw-shim.h"
export BINDGEN_EXTRA_CLANG_ARGS_x86_64_pc_windows_gnu="--target=x86_64-w64-mingw32 -isystem /usr/x86_64-w64-mingw32/include"
CARGO_PROFILE_RELEASE_STRIP=false CARGO_PROFILE_RELEASE_DEBUG=line-tables-only \
  npx tauri build --target x86_64-pc-windows-gnu --bundles nsis \
  --config '{"bundle":{"windows":{"signCommand":"'"$(pwd)"'/scripts/sign-helium.sh %1"}}}' -- -Zbuild-std=std,panic_abort
