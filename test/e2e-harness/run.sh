#!/bin/sh
# Runs the in-app test (test/e2e.js, or the file given) inside the real app, under xvfb, against
# the stand-in services in server.py. Linux only. From the project folder:
#
#   cd src-tauri && cargo build --features e2e && cd ..
#   sh test/e2e-harness/run.sh                         # the whole suite, 45 to 60 minutes
#   python3 test/e2e-harness/select.py "playlist" && sh test/e2e-harness/run.sh /tmp/e2e-sel.js
#
# The front end is built into the binary, so after changing anything under web/ run
# `npm run build:web` and `cargo build --features e2e` again before a run.
# Writes the app's output to /tmp/e2e-run.log and the stand-ins' requests to /tmp/e2e-server.log.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
JS=${1:-$ROOT/test/e2e.js}
BIN=$ROOT/src-tauri/target/debug/calendar
FIX=${HARNESS_FIXTURES:-/tmp/e2e}
PORT=${HARNESS_PORT:-8766}
IMAP_PORT=${HARNESS_IMAP_PORT:-8767}
LOG=/tmp/e2e-run.log
[ -x "$BIN" ] || { echo "No test build: run cargo build --features e2e in src-tauri first." >&2; exit 2; }

# a run left behind by an earlier one makes this one hang with no output
pkill -f "$BIN" 2>/dev/null || true
pkill -f "$HERE/server.py" 2>/dev/null || true
pkill -f "$HERE/imap.py" 2>/dev/null || true
sleep 0.5

HARNESS_FIXTURES=$FIX python3 "$HERE/fixtures.py" >/dev/null
HARNESS_PORT=$PORT HARNESS_FIXTURES=$FIX python3 "$HERE/server.py" 2>/tmp/e2e-server.log &
SERVER=$!
HARNESS_IMAP_PORT=$IMAP_PORT python3 "$HERE/imap.py" 2>/tmp/e2e-imap.log &
IMAP=$!
trap 'kill $SERVER $IMAP 2>/dev/null || true' EXIT INT TERM
up=no
for _ in 1 2 3 4 5 6 7 8 9 10; do
  if python3 -c "import socket,sys; s=socket.socket(); s.settimeout(0.3); sys.exit(s.connect_ex(('127.0.0.1', $PORT)))" \
     && python3 -c "import socket,sys; s=socket.socket(); s.settimeout(0.3); sys.exit(s.connect_ex(('127.0.0.1', $IMAP_PORT)))"; then up=yes; break; fi
  sleep 0.3
done
# a stand-in that did not start would fail every online check for the wrong reason
[ "$up" = yes ] || { echo "The stand-in servers did not start:" >&2; cat /tmp/e2e-server.log /tmp/e2e-imap.log >&2; exit 2; }

# every KEY=value the fixtures made (values may hold spaces)
while IFS= read -r line; do export "$line"; done < "$FIX/env"
export CAL_TEST_JS=$JS
export CAL_DATA_DIR=$FIX/data
export CAL_TEST_ONLINE_BASE=http://127.0.0.1:$PORT
export CAL_TEST_YT_BASE=http://127.0.0.1:$PORT
export CAL_TEST_WEATHER_BASE=http://127.0.0.1:$PORT/weather
export CAL_TEST_IMAP=127.0.0.1:$IMAP_PORT
# 2.9: stands in for Windows Hello on Linux (hello.rs): its text plays the part of the Hello key
export CAL_TEST_HELLO=e2e-hello-key
# 3.0 Assistants: the helper as built by (cd mcp-helper && cargo build --release)
[ -x "$ROOT/mcp-helper/target/release/helium-mcp" ] && export CAL_TEST_MCP_HELPER="$ROOT/mcp-helper/target/release/helium-mcp"
# 2.9 item 25: the Luau server (sh scripts/fetch-luau-lsp.sh linux puts it there)
[ -x "$ROOT/src-tauri/lsp/linux/luau-lsp" ] && export CAL_TEST_LUAU_LSP="$ROOT/src-tauri/lsp/linux/luau-lsp"
# 3.8 iPhone screen: a script in the place of uxplay sends a test picture (needs ffmpeg)
command -v ffmpeg >/dev/null 2>&1 && export CAL_TEST_PHONE=$HERE/uxplay
# 3.2 updates: a stand-in release, a throw-away key, and a file that plays the part of the program
export CAL_TEST_UPDATE_URL=http://127.0.0.1:$PORT/update/latest.json
export CAL_TEST_UPDATE_PUBKEY=$(cat "$ROOT/test/fixtures/update/test-key.pub")
export CAL_TEST_UPDATE_EXE=$FIX/Helium-old.AppImage
export CAL_TEST_UPDATE_STAY=1
printf 'the old version' > "$CAL_TEST_UPDATE_EXE"
# 3.6: R. The package site is a stand-in; the R of this machine is used when there is one, and the
# question whether it may run is answered no the first time and yes after that
export CAL_TEST_R_REPO=http://127.0.0.1:$PORT/r-repo
export CAL_TEST_R_ASK=no,yes
export CAL_TEST_R=$(command -v Rscript >/dev/null 2>&1 && command -v R || echo none)
export CAL_TEST_PICK_R=$FIX/r-work
rm -rf "$FIX/r-work" && mkdir -p "$FIX/r-work"
export CAL_TEST_STARTER=$ROOT/starter-library
export CAL_TEST_WATCH_LOCAL=http://127.0.0.1:$PORT/watch/
export CAL_TEST_NO_OPEN=1
export CAL_TEST_VAULT_FAST=1
# the vault's folder, and the one it is moved to
rm -rf /tmp/e2e-vault /tmp/e2e-vault2; mkdir -p /tmp/e2e-vault2
export CAL_TEST_VAULT_DIR="/tmp/e2e-vault/Helium Vault"
export CAL_TEST_PICK_VAULTDIR=/tmp/e2e-vault2
# a stand-in for Wi-Fi, sound and the rest: a test never touches the computer it runs on
export CAL_TEST_SYSTEM=1
rm -rf "$CAL_DATA_DIR" && mkdir -p "$CAL_DATA_DIR"

cd "$ROOT"
status=0
timeout 4200 xvfb-run -a -s "-screen 0 1600x1000x24" "$BIN" >"$LOG" 2>&1 || status=$?
grep -E '^(PASS|FAIL)  |passed, .* failed' "$LOG" || true
grep -c '^PASS  ' "$LOG" | sed 's/^/checks passed: /'
grep -c '^FAIL  ' "$LOG" | sed 's/^/checks failed: /'
missing=$(grep -c 'MISSING' /tmp/e2e-server.log || true)
[ "$missing" = 0 ] || echo "stand-in paths with no answer: $missing (see /tmp/e2e-server.log)"
exit $status
