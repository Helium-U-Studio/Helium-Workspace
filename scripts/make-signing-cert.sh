#!/bin/sh
# Makes a new self-signed code-signing certificate for "Helium U Studios", valid for 3 years,
# in ~/.helium-signing/ (outside the project). Use it only when the existing certificate is not
# available: a new one has a different fingerprint, so anything a PC learned to trust about the
# old one does not carry over. Refuses to overwrite a certificate that is already there.
set -eu
DIR=${HELIUM_SIGNING_DIR:-$HOME/.helium-signing}
PFX=$DIR/helium-u-studios.pfx
[ ! -e "$PFX" ] || { echo "A certificate is already at $PFX; move it away first if you really want a new one." >&2; exit 1; }
umask 077
mkdir -p "$DIR"
openssl rand -base64 33 | tr -d '\n' > "$DIR/pass"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
openssl req -x509 -newkey rsa:3072 -sha256 -days 1095 -nodes \
  -keyout "$TMP/key.pem" -out "$DIR/helium-u-studios.crt" \
  -subj "/CN=Helium U Studios/O=Helium U Studios" \
  -addext "keyUsage=critical,digitalSignature" -addext "extendedKeyUsage=codeSigning" 2>/dev/null
openssl pkcs12 -export -inkey "$TMP/key.pem" -in "$DIR/helium-u-studios.crt" \
  -name "Helium U Studios" -out "$PFX" -passout "file:$DIR/pass"
echo "Made $PFX (password in $DIR/pass). Fingerprint:"
openssl x509 -in "$DIR/helium-u-studios.crt" -noout -fingerprint -sha256
