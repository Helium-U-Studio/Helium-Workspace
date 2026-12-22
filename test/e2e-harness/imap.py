#!/usr/bin/env python3
"""A plain-TCP IMAP stand-in for the Gmail alerts check (src-tauri/src/mail.rs, CAL_TEST_IMAP).

It speaks just the commands mail.rs sends: LOGIN, EXAMINE, UID SEARCH UNSEEN, UID FETCH of the
From/Subject/Date headers, and LOGOUT. One account, me@gmail.com, whose app password is
"abcdabcdabcdabcd" (the app removes the spaces Google shows it with). Three unread messages,
UIDs 103 to 105; one subject is MIME-encoded, so decoding is checked as well.
"""
import os
import socketserver
import sys

PORT = int(os.environ.get("HARNESS_IMAP_PORT", "8767"))
USER, PASSWORD = "me@gmail.com", "abcdabcdabcdabcd"
MAIL = {
    103: ("Ada Lovelace <ada@example.org>", "Lab results are in", "Tue, 15 Dec 2026 09:00:00 +0000"),
    104: ("bob@example.org", "=?UTF-8?B?Q2Fmw6kgbWVldGluZw==?=", "Wed, 16 Dec 2026 10:30:00 +0000"),
    105: ("Roblox <noreply@roblox.com>", "Your game got a review", "Thu, 17 Dec 2026 18:45:00 +0000"),
}


def unquote(s):
    s = s.strip()
    if s.startswith('"') and s.endswith('"'):
        return s[1:-1].replace('\\"', '"').replace("\\\\", "\\")
    return s


class Session(socketserver.StreamRequestHandler):
    def send(self, text):
        self.wfile.write(text if isinstance(text, bytes) else text.encode("utf-8"))

    def handle(self):
        try:
            self.session()
        except (ConnectionResetError, BrokenPipeError):
            pass  # run.sh's "is it up yet?" probe connects and leaves at once

    def session(self):
        self.send("* OK [CAPABILITY IMAP4rev1] Helium stand-in ready\r\n")
        authed = False
        for raw in self.rfile:
            line = raw.decode("utf-8", "replace").rstrip("\r\n")
            sys.stderr.write(f"[imap] {line[:120] if 'LOGIN' not in line else line.split(' LOGIN')[0] + ' LOGIN …'}\n")
            tag, _, rest = line.partition(" ")
            cmd = rest.upper()
            if cmd.startswith("LOGIN "):
                args = rest[6:]
                # two quoted strings
                parts, cur, q, esc = [], "", False, False
                for ch in args:
                    if esc:
                        cur += ch; esc = False
                    elif ch == "\\":
                        esc = True
                    elif ch == '"':
                        q = not q
                        if not q:
                            parts.append(cur); cur = ""
                    elif q:
                        cur += ch
                if len(parts) == 2 and parts[0] == USER and parts[1] == PASSWORD:
                    authed = True
                    self.send(f"{tag} OK LOGIN completed\r\n")
                else:
                    self.send(f"{tag} NO [AUTHENTICATIONFAILED] Invalid credentials\r\n")
            elif not authed and not cmd.startswith("LOGOUT"):
                self.send(f"{tag} BAD not logged in\r\n")
            elif cmd.startswith("EXAMINE"):
                self.send(f"* {len(MAIL)} EXISTS\r\n* OK [UIDVALIDITY 1] ok\r\n{tag} OK [READ-ONLY] EXAMINE completed\r\n")
            elif cmd.startswith("UID SEARCH"):
                self.send("* SEARCH " + " ".join(str(u) for u in sorted(MAIL)) + f"\r\n{tag} OK SEARCH completed\r\n")
            elif cmd.startswith("UID FETCH"):
                want = rest.split()[2]
                uids = [int(x) for x in want.split(",") if x.isdigit()]
                for seq, uid in enumerate(sorted(u for u in uids if u in MAIL), 1):
                    frm, subj, date = MAIL[uid]
                    body = f"From: {frm}\r\nSubject: {subj}\r\nDate: {date}\r\n\r\n".encode("utf-8")
                    self.send(f"* {seq} FETCH (UID {uid} BODY[HEADER.FIELDS (FROM SUBJECT DATE)] {{{len(body)}}}\r\n".encode() + body + b")\r\n")
                self.send(f"{tag} OK FETCH completed\r\n")
            elif cmd.startswith("LOGOUT"):
                self.send(f"* BYE\r\n{tag} OK LOGOUT completed\r\n")
                return
            else:
                self.send(f"{tag} BAD unknown command\r\n")


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    with Server(("127.0.0.1", PORT), Session) as s:
        sys.stderr.write(f"[imap] listening on 127.0.0.1:{PORT}\n")
        s.serve_forever()
