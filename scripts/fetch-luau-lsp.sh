#!/bin/sh
# Fetches luau-lsp, the Luau language server Library › Code ships with (2.9 item 25), into
# src-tauri/lsp/<platform>/. Needs internet once; a copy already there with the right checksum is
# kept. Run from the project folder before a build:
#
#   sh scripts/fetch-luau-lsp.sh windows    (or macos, or linux)
#
# Pinned to one release, checked by SHA-256, so a build never takes an unexpected program.
# luau-lsp is MIT (docs/licences/luau-lsp-LICENSE.txt). The Roblox type definitions beside it
# (src-tauri/lsp/globalTypes.PluginSecurity.d.luau) come from the same release's source and are
# kept in the repository; the API docs file is not shipped (docs/decisions/034).
set -eu
PLAT=${1:?give windows, macos or linux}
VERSION=1.71.0
BASE="https://github.com/JohnnyMorganz/luau-lsp/releases/download/$VERSION"
case "$PLAT" in
  windows) ASSET=luau-lsp-win64.zip;          SUM=161e790671463b39b2f5060df1846c2e7cb1caa62bb579d0e49c695045cf1693; BIN=luau-lsp.exe ;;
  macos)   ASSET=luau-lsp-macos.zip;          SUM=612629aebc90b80d5925409d42958bacbca4921879ed01474308af1324dea726; BIN=luau-lsp ;;
  linux)   ASSET=luau-lsp-linux-x86_64.zip;   SUM=8da6ed202c577bca5907ba40d43eb8f50c8807f427a866622c8831fdc11418c2; BIN=luau-lsp ;;
  *) echo "fetch-luau-lsp: give windows, macos or linux" >&2; exit 1 ;;
esac
OUT=src-tauri/lsp/$PLAT
STAMP="$OUT/.zip-sha256"
if [ -f "$OUT/$BIN" ] && [ "$(cat "$STAMP" 2>/dev/null || true)" = "$SUM" ]; then
  echo "luau-lsp $VERSION for $PLAT is already in $OUT"; exit 0
fi
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
ZIP="$TMP/$ASSET"
if [ -n "${LUAU_LSP_ZIP:-}" ]; then cp "$LUAU_LSP_ZIP" "$ZIP"; else curl -fsSL --retry 3 -o "$ZIP" "$BASE/$ASSET"; fi
# macOS has shasum, not sha256sum
if command -v sha256sum >/dev/null; then got=$(sha256sum "$ZIP" | cut -d' ' -f1); else got=$(shasum -a 256 "$ZIP" | cut -d' ' -f1); fi
[ "$got" = "$SUM" ] || { echo "fetch-luau-lsp: $ASSET has checksum $got, expected $SUM; not used" >&2; exit 1; }
# only the one program comes out of the zip, into a folder of its own
mkdir -p "$TMP/x" "$OUT"
# GitHub's Windows machines have 7-Zip but no unzip
if command -v unzip >/dev/null; then unzip -q -o "$ZIP" "$BIN" -d "$TMP/x"
else (cd "$TMP/x" && 7z x -y "../$ASSET" "$BIN" >/dev/null); fi
[ -f "$TMP/x/$BIN" ] || { echo "fetch-luau-lsp: $ASSET holds no $BIN" >&2; exit 1; }
cp "$TMP/x/$BIN" "$OUT/$BIN"
chmod +x "$OUT/$BIN"
echo "$SUM" > "$STAMP"
echo "luau-lsp $VERSION for $PLAT is in $OUT ($(wc -c < "$OUT/$BIN") bytes)"
