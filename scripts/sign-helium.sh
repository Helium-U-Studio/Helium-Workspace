#!/bin/sh
# Signs one Windows file (exe or installer) in place with the Helium U Studios certificate.
# Called by scripts/build-windows.sh through Tauri's signCommand, once per file. See docs/RELEASE.md.
#
#   HELIUM_PFX             the certificate and its key (default ~/.helium-signing/helium-u-studios.pfx)
#   HELIUM_PFX_PASS_FILE   a file holding its password on one line (default ~/.helium-signing/pass)
#
# Neither file is ever in the project folder (*.pfx is in .gitignore). The signature carries no
# timestamp: timestamping needs a time-stamp server on the internet, and the build machine has
# none it may reach. Without one, Windows treats the signature as valid only while the
# certificate is.
set -eu
FILE=$1
PFX=${HELIUM_PFX:-$HOME/.helium-signing/helium-u-studios.pfx}
PASS=${HELIUM_PFX_PASS_FILE:-$HOME/.helium-signing/pass}
# HELIUM_UNSIGNED=1: a test build made without the certificate. Said out loud, never by accident:
# pack-windows.sh then needs the same setting and puts "unsigned" in the zip's name.
[ "${HELIUM_UNSIGNED:-}" != 1 ] || { echo "sign-helium: NOT signed (HELIUM_UNSIGNED=1): $FILE"; exit 0; }
[ -f "$PFX" ] || { echo "sign-helium: no certificate at $PFX (run scripts/make-signing-cert.sh, or put the existing one there)" >&2; exit 1; }
[ -f "$PASS" ] || { echo "sign-helium: no password file at $PASS" >&2; exit 1; }
OUT="$FILE.signing"
rm -f "$OUT"
osslsigncode sign -pkcs12 "$PFX" -readpass "$PASS" -h sha256 \
  -n "Helium Workspace" -in "$FILE" -out "$OUT" >/dev/null
mv "$OUT" "$FILE"
echo "sign-helium: signed $FILE"
