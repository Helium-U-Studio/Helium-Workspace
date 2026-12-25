#!/bin/sh
# Packs a finished Windows build into dist/"Helium Workspace Windows <name>.zip". Run from the
# project folder after scripts/build-windows.sh:
#
#   sh scripts/pack-windows.sh "2.8 test 1"
#
# The zip holds one folder, "Helium Workspace", with the portable app (run it from the folder,
# nothing installed), the signed installer, the starter Library, the Luau language server (lsp/)
# and the user docs. Some browsers
# block bare .exe downloads, so Windows builds only ever leave as this zip.
#
# It refuses to make a zip unless both programs are there, signed by the Helium U Studios
# certificate, and need only Windows' own DLLs (plus WebView2Loader.dll beside them); and it
# re-reads the finished zip to check every file went in. (The "2.7 test 7" zip that came back
# on 18 Dec held only empty folders.)
set -eu
NAME=${1:?give the build name, for example "2.8 test 1"}
ROOT=$(pwd)
VER=$(node -p "require('./src-tauri/tauri.conf.json').version")
REL=src-tauri/target/x86_64-pc-windows-gnu/release
SETUP=$(ls "$REL"/bundle/nsis/*"$VER"*-setup.exe 2>/dev/null | head -1 || true)
CRT=${HELIUM_CRT:-$HOME/.helium-signing/helium-u-studios.crt}
fail() { echo "pack-windows: $*" >&2; exit 1; }
# HELIUM_UNSIGNED=1 (see sign-helium.sh): packs a build made without the certificate, and says so in
# the zip's name and its READ ME. Without it an unsigned program is still refused.
UNSIGNED=${HELIUM_UNSIGNED:-}
signed() { [ "$UNSIGNED" = 1 ] || osslsigncode verify -CAfile "$CRT" -in "$1" 2>/dev/null | grep -q "Signature verification: ok"; }
SIGNED_NOTE='Windows may say it protected your PC: press "More info", then "Run anyway". The programs are
signed by Helium U Studios with its own certificate, which Windows does not know by itself.'
if [ "$UNSIGNED" = 1 ]; then
  NAME="$NAME (unsigned)"
  SIGNED_NOTE='This is a test build and is NOT signed. Windows will say "Windows protected your PC" with an unknown
publisher: press "More info", then "Run anyway".'
fi

[ -n "$SETUP" ] && [ -f "$SETUP" ] || fail "no installer for version $VER in $REL/bundle/nsis (run scripts/build-windows.sh)"
command -v 7z >/dev/null || fail "7z is needed (apt-get install p7zip-full)"
# The portable app is the exe from inside the installer: Tauri signs it there, then writes its
# bundle type into the loose copy in $REL, which breaks that copy's signature.
PAYLOAD=$(mktemp -d)
7z x -y -o"$PAYLOAD" "$SETUP" "Helium Workspace.exe" WebView2Loader.dll >/dev/null || fail "could not read the installer"
EXE="$PAYLOAD/Helium Workspace.exe"
[ -f "$EXE" ] || fail "the installer holds no Helium Workspace.exe"
for f in "$EXE" "$SETUP" "$PAYLOAD/WebView2Loader.dll"; do
  signed "$f" || fail "not signed with the Helium U Studios certificate: $f"
done
# only Windows' own DLLs (and WebView2's loader, shipped beside the exe)
extra=$(x86_64-w64-mingw32-objdump -p "$EXE" | sed -n 's/^\s*DLL Name: //p' | tr 'A-Z' 'a-z' |
  grep -v -E '^(kernel32|user32|gdi32|advapi32|shell32|ole32|oleaut32|comctl32|comdlg32|shlwapi|ws2_32|userenv|bcrypt|bcryptprimitives|crypt32|ntdll|dwmapi|uxtheme|winmm|imm32|version|setupapi|propsys|secur32|iphlpapi|dbghelp|msimg32|winspool\.drv|uiautomationcore|api-ms-win-[a-z0-9-]*|mfplat|mf|mfreadwrite|mmdevapi|avrt|ksuser|d3d11|dxgi|dcomp|d2d1|dwrite|windowscodecs|wtsapi32|powrprof|cfgmgr32|hid|msvcrt|oleacc|psapi|rpcrt4|webview2loader|winhttp|wininet|urlmon|mpr|netapi32|credui|dnsapi|ncrypt|normaliz|opengl32|glu32|usp10|wldap32|mswsock|wintrust|sspicli|combase|shcore|ntoskrnl\.exe)\.dll$' || true)
[ -z "$extra" ] || fail "the exe needs DLLs Windows does not have: $extra"

STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE" "$PAYLOAD"' EXIT
APP="$STAGE/Helium Workspace"
mkdir -p "$APP/docs"
cp "$EXE" "$APP/"
cp "$PAYLOAD/WebView2Loader.dll" "$APP/"
cp "$SETUP" "$APP/Helium Workspace $VER setup.exe"
cp -R starter-library "$APP/starter-library"
# 2.9 item 25: the Luau language server beside the portable app, as the installer puts it
# (luau-lsp is MIT; the build signs the copy it ships, as distributor: decision 034)
LSPEXE=src-tauri/lsp/windows/luau-lsp.exe
[ -f "$LSPEXE" ] || fail "no $LSPEXE (run: sh scripts/fetch-luau-lsp.sh windows)"
7z l "$SETUP" | grep -q "luau-lsp.exe" || fail "the installer does not hold lsp/luau-lsp.exe"
# 3.0: helium-mcp beside the portable app, as the installer puts it (signed by the build)
MCPEXE="$PAYLOAD/mcp/helium-mcp.exe"
7z x -y -o"$PAYLOAD" "$SETUP" "mcp/helium-mcp.exe" >/dev/null || fail "the installer does not hold mcp/helium-mcp.exe"
signed "$MCPEXE" || fail "helium-mcp.exe is not signed with the Helium U Studios certificate"
mkdir -p "$APP/mcp" && cp "$MCPEXE" "$APP/mcp/"
mkdir -p "$APP/lsp"
cp "$LSPEXE" src-tauri/lsp/globalTypes.PluginSecurity.d.luau "$APP/lsp/"
# 3.6: webR beside the portable app, as the installer puts it
[ -f src-tauri/r/webr/R.wasm ] || fail "no src-tauri/r/webr (run: node scripts/fetch-webr.mjs)"
7z l "$SETUP" | grep -q "R.wasm" || fail "the installer does not hold r/webr/R.wasm"
mkdir -p "$APP/r" && cp -R src-tauri/r/webr "$APP/r/webr"
cp docs/USER-GUIDE.md docs/TROUBLESHOOTING.md CHANGELOG.md "$APP/docs/"
cp LICENSE "$APP/LICENSE.txt"
cp docs/licences/THIRD-PARTY.txt "$APP/"
mkdir -p "$APP/docs/licences" && cp docs/licences/* "$APP/docs/licences/"
cat > "$APP/READ ME FIRST.txt" <<EOF
Helium Workspace $VER ($NAME), by Helium U Studios

Two ways to use it:
  - Run "Helium Workspace.exe" from this folder. Nothing is installed; keep the folder together.
  - Or run "Helium Workspace $VER setup.exe" to install it like any other program.

$SIGNED_NOTE

Your data stays in %APPDATA%\\Helium Workspace and is shared by both ways of running it.
The user guide and troubleshooting notes are in the docs folder.
EOF

mkdir -p dist
OUT="$ROOT/dist/Helium Workspace Windows $NAME.zip"
rm -f "$OUT"
(cd "$STAGE" && zip -q -r -X "$OUT" "Helium Workspace")

# read it back: every file must be in it, and the two programs whole
listing=$(unzip -l "$OUT")
for want in "Helium Workspace/Helium Workspace.exe" "Helium Workspace/Helium Workspace $VER setup.exe" "Helium Workspace/starter-library/" "Helium Workspace/lsp/luau-lsp.exe" "Helium Workspace/mcp/helium-mcp.exe" "Helium Workspace/r/webr/R.wasm" "Helium Workspace/lsp/globalTypes.PluginSecurity.d.luau" "Helium Workspace/docs/USER-GUIDE.md" "Helium Workspace/READ ME FIRST.txt"; do
  echo "$listing" | grep -qF "$want" || fail "the zip is missing $want"
done
for f in "Helium Workspace.exe" "Helium Workspace $VER setup.exe"; do
  inzip=$(unzip -p "$OUT" "Helium Workspace/$f" | sha256sum | cut -d' ' -f1)
  [ "$f" = "Helium Workspace.exe" ] && src="$EXE" || src="$SETUP"
  [ "$inzip" = "$(sha256sum "$src" | cut -d' ' -f1)" ] || fail "$f in the zip differs from the build"
done
unzip -tq "$OUT" >/dev/null || fail "the zip does not test clean"
echo "$OUT"
unzip -l "$OUT" | tail -1
