#!/bin/sh
# Packs the source into dist/"Helium_Workspace_source_<version>.zip": every file git would keep,
# nothing it ignores (builds, node_modules, fetched programs), and never signing material.
# Run from the project folder:   sh scripts/pack-source.sh
#
# It refuses when a bundled part is missing. (The 3.0.1-alpha.6 source zip had lost web/vendor/monaco,
# pdfjs and vrm, src-tauri/vendor and the Luau types, so it could not build a complete app.)
set -eu
VER=$(node -p "require('./src-tauri/tauri.conf.json').version")
fail() { echo "pack-source: $*" >&2; exit 1; }
for need in LICENSE docs/licences/THIRD-PARTY.txt web/vendor/monaco/vs/loader.js web/vendor/pdfjs/pdf.min.mjs web/vendor/vrm/helium-vrm.js web/vendor/live2d/helium-live2d.js \
  src-tauri/vendor/whisper-rs-sys/PATCHES.md src-tauri/vendor/whisper-rs-sys/whisper.cpp/CMakeLists.txt src-tauri/lsp/globalTypes.PluginSecurity.d.luau src-tauri/r/helium.R scripts/fetch-webr.mjs .github/workflows/build.yml; do
  [ -f "$need" ] || fail "missing $need"
done
node scripts/build-web.mjs --check || fail "run npm run build:web first"
STAGE=$(mktemp -d); trap 'rm -rf "$STAGE"' EXIT
# a throwaway git index reads .gitignore the way git does, whether or not this folder is a repository
GIT_DIR="$STAGE/git" git init -q
GIT_DIR="$STAGE/git" GIT_WORK_TREE=. git ls-files -z --others --exclude-standard > "$STAGE/list"
if tr '\0' '\n' < "$STAGE/list" | grep -iE '\.(pfx|p12|key|pem)$|helium-signing|(^|/)pass$'; then fail "signing material in the project folder"; fi
mkdir -p dist
OUT="$(pwd)/dist/Helium_Workspace_source_$VER.zip"
rm -f "$OUT"
tr '\0' '\n' < "$STAGE/list" | grep -v '^\.git/' | zip -q -X -@ "$OUT"
unzip -tq "$OUT" >/dev/null || fail "the zip does not test clean"
echo "$OUT"
unzip -l "$OUT" | tail -1
