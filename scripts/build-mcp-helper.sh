#!/bin/sh
# Builds helium-mcp (mcp-helper/, decision 036), the small program Claude starts to reach a
# running Helium, and puts it in src-tauri/mcp/<platform>/ for the installer and the zip.
# Run from the project folder before a build:
#
#   sh scripts/build-mcp-helper.sh windows    (or macos, or linux)
#
# windows is cross-built on Linux with MinGW, as the app is (scripts/build-windows.sh); macos
# builds both CPU kinds and joins them (run on a Mac); linux builds for this machine.
set -eu
PLAT=${1:?give windows, macos or linux}
OUT=$(pwd)/src-tauri/mcp/$PLAT
mkdir -p "$OUT"
cd mcp-helper
case "$PLAT" in
  windows)
    RUSTC_BOOTSTRAP=1 cargo build --release --locked --target x86_64-pc-windows-gnu -Zbuild-std=std,panic_abort
    cp target/x86_64-pc-windows-gnu/release/helium-mcp.exe "$OUT/helium-mcp.exe" ;;
  macos)
    cargo build --release --locked --target aarch64-apple-darwin
    cargo build --release --locked --target x86_64-apple-darwin
    lipo -create -output "$OUT/helium-mcp" target/aarch64-apple-darwin/release/helium-mcp target/x86_64-apple-darwin/release/helium-mcp ;;
  linux)
    cargo build --release --locked
    cp target/release/helium-mcp "$OUT/helium-mcp" ;;
  *) echo "build-mcp-helper: give windows, macos or linux" >&2; exit 1 ;;
esac
echo "helium-mcp for $PLAT is in $OUT"
