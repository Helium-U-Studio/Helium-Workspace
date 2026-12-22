#!/bin/sh
# Puts the files people download into release/, under plain names. Used by release.yml after a
# build on that system:   sh scripts/collect-release.sh windows|macos|linux
# Only finished programs are copied, by name: nothing else can get into a release.
set -eu
PLAT=${1:?give windows, macos or linux}
VER=$(node -p "require('./src-tauri/tauri.conf.json').version")
T=src-tauri/target
mkdir -p release
one() { # one <pattern...>: exactly one file must match
  [ "$#" -eq 1 ] && [ -f "$1" ] || { echo "collect-release: expected one file, got: $*" >&2; exit 1; }
}
case "$PLAT" in
  windows)
    set -- "$T"/release/bundle/nsis/*-setup.exe; one "$@"
    # in a .zip, because some browsers refuse a bare .exe
    mkdir -p "$T/zip"; cp "$1" "$T/zip/Helium Workspace $VER setup.exe"; cp docs/licences/*.txt "$T/zip/"; cp LICENSE "$T/zip/LICENSE.txt"
    (cd "$T/zip" && 7z a -tzip "../Helium-Workspace-$VER-Windows.zip" ./* >/dev/null)
    mv "$T/Helium-Workspace-$VER-Windows.zip" release/ ;;
  macos)
    set -- "$T"/universal-apple-darwin/release/bundle/dmg/*.dmg; one "$@"
    cp "$1" "release/Helium-Workspace-$VER-Mac.dmg"
    # what an installed Helium downloads to update itself; COPYFILE_DISABLE leaves out the ._ files
    # that would break the app's own signature
    COPYFILE_DISABLE=1 tar -czf "release/Helium-Workspace-$VER-Mac-update.tar.gz" \
      -C "$T/universal-apple-darwin/release/bundle/macos" "Helium Workspace.app" ;;
  linux)
    set -- "$T"/release/bundle/appimage/*.AppImage; one "$@"
    cp "$1" "release/Helium-Workspace-$VER-Linux.AppImage"
    set -- "$T"/release/bundle/deb/*.deb; one "$@"
    cp "$1" "release/Helium-Workspace-$VER-Linux.deb" ;;
  *) echo "collect-release: give windows, macos or linux" >&2; exit 1 ;;
esac
ls -l release
