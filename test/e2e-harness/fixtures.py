#!/usr/bin/env python3
"""Makes every file the in-app test picks, opens or serves, under one folder (default /tmp/e2e).

Run by run.sh before each run; safe to run again (it rebuilds the folder). Each file's
contents are what test/e2e.js checks for, so change them only together with the test.
Needs Python 3.8+, and for the pictures, documents and sounds: Pillow, python-docx, reportlab
and ffmpeg (all present on the build machine). Anything that needs a download (the VRM sample,
the whisper.cpp test model) is fetched once into HARNESS_CACHE and reused.
"""
import io
import json
import os
import shutil
import struct
import subprocess
import sys
import urllib.request
import wave
import zipfile

ROOT = os.environ.get("HARNESS_FIXTURES", "/tmp/e2e")
CACHE = os.environ.get("HARNESS_CACHE", os.path.expanduser("~/.cache/helium-e2e"))


def path(*p):
    return os.path.join(ROOT, *p)


def write(rel, data):
    full = path(rel)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "wb" if isinstance(data, (bytes, bytearray)) else "w") as f:
        f.write(data)
    return full


def png(w, h, rgb):
    from PIL import Image
    b = io.BytesIO()
    Image.new("RGB", (w, h), rgb).save(b, "PNG")
    return b.getvalue()


def wav_tone(seconds=1.0, hz=440, rate=16000):
    import math
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        frames = b"".join(struct.pack("<h", int(8000 * math.sin(2 * math.pi * hz * i / rate))) for i in range(int(seconds * rate)))
        w.writeframes(frames)
    return b.getvalue()


def ffmpeg(args, out):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args, out], check=True)
    return out


# ---------------------------------------------------------------- calendar, music, media

ICS = """BEGIN:VCALENDAR\r
VERSION:2.0\r
PRODID:-//Helium e2e//EN\r
X-WR-CALNAME:Football club\r
BEGIN:VEVENT\r
UID:five-a-side-1@e2e\r
DTSTART:20270114T190000Z\r
DTEND:20270114T200000Z\r
SUMMARY:Five-a-side\r
END:VEVENT\r
END:VCALENDAR\r
"""


# 2.8c: events with named zones, one this computer knows and one it does not
ICS_ZONED = """BEGIN:VCALENDAR\r
VERSION:2.0\r
X-WR-CALNAME:Work\r
BEGIN:VEVENT\r
UID:standup-ny@e2e\r
DTSTART;TZID=America/New_York:20270105T090000\r
DTEND;TZID=America/New_York:20270105T093000\r
SUMMARY:Standup NY\r
END:VEVENT\r
BEGIN:VEVENT\r
UID:outlook-zone@e2e\r
DTSTART;TZID=GMT Standard Time:20270106T100000\r
DTEND;TZID=GMT Standard Time:20270106T110000\r
SUMMARY:Outlook zone\r
END:VEVENT\r
END:VCALENDAR\r
"""

TRELLO = {
    "name": "SkyArena sprint",
    "lists": [{"id": "L1", "name": "To do", "pos": 1}, {"id": "L2", "name": "Doing", "pos": 2}, {"id": "L3", "name": "Old", "closed": True, "pos": 3}],
    "cards": [
        {"id": "c1", "name": "Parry window", "desc": "Frames 6 to 11", "idList": "L1", "pos": 1, "due": "2027-01-05T17:00:00.000Z", "dueComplete": False, "labels": [{"name": "combat"}]},
        {"id": "c2", "name": "Stagger reset", "idList": "L1", "pos": 2},
        {"id": "c3", "name": "Netcode pass", "idList": "L2", "pos": 1, "dueComplete": True, "due": "2026-12-01T09:00:00.000Z"},
        {"id": "c4", "name": "Archived card", "idList": "L1", "closed": True},
    ],
    "checklists": [{"idCard": "c1", "checkItems": [{"name": "Tune", "state": "complete", "pos": 1}, {"name": "Test", "state": "incomplete", "pos": 2}]}],
}


def vault():
    """An Obsidian-style folder: three notes linking to each other, a table, a picture, and
    .obsidian settings that are not notes."""
    write("vault/Index.md", "---\ntitle: Combat index\n---\n# Combat index\nStart with [[State machine]].\n\n| Move | Frames |\n|---|---|\n| Parry | 6-11 |\n")
    write("vault/Combat/State machine.md", "# State machine\nStates go to [[Parry|the parry]] and back to [[Combat index]].\n![diagram](diagram.png)\n")
    write("vault/Combat/Parry.md", "Parry notes, ==important==.\n")
    write("vault/.obsidian/workspace.md", "not a note")
    return path("vault")


def epub(dst):
    ch1 = '<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>One</title><script>bad()</script></head><body><h1>Chapter one</h1><p>It was a bright cold day in April.</p><script>bad()</script></body></html>'
    ch2 = '<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>Two</title></head><body><h1>Chapter two</h1><p>A pangolin walked through the garden.</p></body></html>'
    opf = """<?xml version='1.0' encoding='utf-8'?>
<package xmlns='http://www.idpf.org/2007/opf' version='3.0' unique-identifier='id'>
 <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">tiny-book</dc:identifier><dc:title>Tiny book</dc:title><dc:language>en</dc:language><dc:creator>Helium tests</dc:creator></metadata>
 <manifest><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="ch2.xhtml" media-type="application/xhtml+xml"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/></manifest>
 <spine><itemref idref="c1"/><itemref idref="c2"/></spine>
</package>"""
    nav = '<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol><li><a href="ch1.xhtml">One</a></li><li><a href="ch2.xhtml">Two</a></li></ol></nav></body></html>'
    container = '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
    with zipfile.ZipFile(dst, "w") as z:
        z.writestr(zipfile.ZipInfo("mimetype"), "application/epub+zip", compress_type=zipfile.ZIP_STORED)
        z.writestr("META-INF/container.xml", container)
        z.writestr("OEBPS/content.opf", opf)
        z.writestr("OEBPS/nav.xhtml", nav)
        z.writestr("OEBPS/ch1.xhtml", ch1)
        z.writestr("OEBPS/ch2.xhtml", ch2)


def docx(dst):
    import docx as d
    doc = d.Document()
    doc.core_properties.title = "Report"
    doc.add_heading("Quarterly mitochondria report", 1)
    doc.add_paragraph("Respiration rates were steady across the three samples.")
    doc.save(dst)


def fasta():
    # three sequences, 68 bases, 38 of them G or C: 55.9 %; GGGCCCATAT appears once
    seqs = [
        ("seq1 first", "GGGCCCATATGCGCAT"),                                  # 16, GC 10
        ("seq2 second", "ATGCGCGCTAGCTAGGCCAT"),                             # 20, GC 12
        ("seq3 third", "ATATCGCGGCAATTGACGTAGCATTGCCGTAC"),                   # 32, GC 16
    ]
    total = sum(len(s) for _, s in seqs)
    gc = sum(s.count("G") + s.count("C") for _, s in seqs)
    assert total == 68 and gc == 38, (total, gc)
    return "".join(f">{name}\n{s}\n" for name, s in seqs)


GROWTH = "well,od600,hours\nA1,0.52,4\nB1,0.11,4\nC1,0.34,4\n"


def library_files():
    out = []
    out.append(write("lib/genes.fasta", fasta()))
    out.append(write("lib/growth.csv", GROWTH))
    eb = path("lib/Tiny book.epub")
    epub(eb)
    out.append(eb)
    dx = path("lib/Report.docx")
    docx(dx)
    out.append(dx)
    # "Stoic notes" gets moved to a shelf, linked to and annotated; "Song A" is deleted and undone
    out.append(write("lib/Stoic notes.txt", "Stoic notes\nNotes from Epictetus.\n\nSome things are up to us and some are not.\nPractise the evening review.\n"))
    out.append(shutil.copy(path("Song A.mp3"), path("lib/Song A.mp3")))
    # a short video: Stage mode (2.8) is checked on it
    out.append(ffmpeg(["-f", "lavfi", "-i", "color=c=teal:s=160x96:d=12:r=10", "-pix_fmt", "yuv420p", "-profile:v", "baseline", "-movflags", "+faststart"], path("lib/Lab clip.mp4")))
    return out


def pdf(dst, pages):
    from reportlab.pdfgen import canvas
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    c = canvas.Canvas(dst)
    for t in pages:
        c.drawString(72, 720, t)
        c.showPage()
    c.save()
    return dst


# ---------------------------------------------------------------- programs (Desktop)

def apps():
    found = ["VS Code.lnk", "Minecraft.lnk", "Games/Steam.lnk", "Discord.lnk", "Opera GX Browser.lnk", "Tools/Paint Tool.lnk", "Uninstall Steam.lnk", "readme.txt"]
    for f in found:
        write(f"apps/{f}", b"stand-in shortcut")
    return write("picked/Extra Tool.lnk", b"stand-in shortcut")


# ---------------------------------------------------------------- downloads kept in a cache

def git(cwd, *args):
    env = dict(os.environ, GIT_AUTHOR_NAME="Tester", GIT_AUTHOR_EMAIL="t@example.invalid", GIT_COMMITTER_NAME="Tester",
               GIT_COMMITTER_EMAIL="t@example.invalid", GIT_AUTHOR_DATE="2026-12-17T10:00:00Z", GIT_COMMITTER_DATE="2026-12-17T10:00:00Z")
    subprocess.run(["git", "-c", "init.defaultBranch=main", *args], cwd=cwd, env=env, check=True, capture_output=True)


def projects():
    """A project folder for 2.8b: a git repo one commit ahead of its upstream, with one changed
    and one new file, and a link that leads out of it. Plus stand-ins for VS Code and GitHub
    Desktop that write the arguments they were given, one line per start, to devlinks.log."""
    base = path("projects")
    up = os.path.join(base, "upstream.git")
    root = os.path.join(base, "SkyArena")
    os.makedirs(base, exist_ok=True)
    git(base, "init", "-q", "--bare", up)
    git(base, "clone", "-q", up, root)
    write("projects/SkyArena/src/Combat/StateMachine.lua", "".join("-- TODO: tune the parry window\n" if i == 42 else f"-- line {i}\n" for i in range(1, 61)))
    write("projects/SkyArena/README.md", "SkyArena\n")
    write("projects/SkyArena/.gitignore", "node_modules\n")
    write("projects/SkyArena/node_modules/lib/index.js", "// TODO: this one is skipped\n")
    git(root, "add", "-A")
    git(root, "commit", "-q", "-m", "Combat states")
    git(root, "push", "-q", "origin", "HEAD:main")
    git(root, "branch", "-q", "--set-upstream-to=origin/main", "main")
    write("projects/SkyArena/src/Combat/Parry.lua", "return {}\n-- FIXME: stagger reset after a parry\n")
    git(root, "add", "-A")
    git(root, "commit", "-q", "-m", "Add parry window")
    write("projects/SkyArena/README.md", "SkyArena, edited\n")
    write("projects/SkyArena/notes.txt", "new\n")
    write("projects/secret.txt", "outside the project\n")
    os.symlink(os.path.join(base, "secret.txt"), os.path.join(root, "escape.txt"))
    log = path("devlinks.log")
    for name in ("code", "github-desktop"):
        sh = write(f"bin/{name}", f"#!/bin/sh\nline='{name}'\nfor a in \"$@\"; do line=\"$line|$a\"; done\nprintf '%s\\n' \"$line\" >> '{log}'\n")
        os.chmod(sh, 0o755)
    return root


def fetch(url, name):
    os.makedirs(CACHE, exist_ok=True)
    dst = os.path.join(CACHE, name)
    if not os.path.exists(dst) or os.path.getsize(dst) == 0:
        sys.stderr.write(f"fixtures: downloading {url}\n")
        with urllib.request.urlopen(url, timeout=120) as r, open(dst + ".part", "wb") as f:
            shutil.copyfileobj(r, f)
        os.replace(dst + ".part", dst)
    return dst


VRM_URL = "https://raw.githubusercontent.com/pixiv/three-vrm/dev/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm"
WHISPER_TEST_MODEL = "https://raw.githubusercontent.com/ggml-org/whisper.cpp/master/models/for-tests-ggml-tiny.bin"


def main():
    if os.path.isdir(ROOT):
        shutil.rmtree(ROOT)
    os.makedirs(ROOT)
    env = {}
    env["CAL_TEST_PICK_ICS"] = write("Football.ics", ICS) + "|" + write("Standup.ics", ICS_ZONED)
    env["CAL_TEST_PICK_TRELLO"] = write("SkyArena board.json", json.dumps(TRELLO))
    env["CAL_TEST_PICK_MDFOLDER"] = vault()
    env["CAL_TEST_PICK_MUSIC"] = ffmpeg(["-f", "lavfi", "-i", "sine=frequency=330:duration=2"], path("Song A.mp3"))
    # a picture, a video and a sound: the media checks count the first two, the MP3 check the third,
    # and the card check wants all three with the picture (named "Clue photo") as the cover
    write("media/dot.png", png(24, 16, (220, 60, 60)))
    env["CAL_TEST_PICK_MEDIA"] = "|".join([
        write("media/Clue photo.png", png(48, 32, (220, 60, 60))),
        ffmpeg(["-f", "lavfi", "-i", "color=c=blue:s=64x48:d=1", "-pix_fmt", "yuv420p"], path("media/clip.mp4")),
        ffmpeg(["-f", "lavfi", "-i", "sine=frequency=550:duration=1"], path("media/Chime.mp3")),
    ])

    env["CAL_TEST_PICK_LIBRARY"] = "|".join(library_files())
    env["CAL_TEST_PICK_BACKUP"] = write("old-backup.json", json.dumps({"version": 2, "events": [{"id": "old1", "title": "From an old backup", "start": "2025-05-01T10:00", "end": "2025-05-01T11:00"}], "categories": [], "settings": {"view": "week"}}))
    os.makedirs(path("save"))
    env["CAL_TEST_SAVE_DIR"] = path("save")
    env["CAL_TEST_PICK_APP"] = apps()
    env["CAL_TEST_APPS_DIR"] = path("apps")
    try:
        shutil.copy(fetch(VRM_URL, "VRM1_Constraint_Twist_Sample.vrm"), path("sample.vrm"))
    except Exception as e:  # the VRM checks then fail and say so; everything else still runs
        sys.stderr.write(f"fixtures: no VRM sample ({e})\n")
    try:
        env["CAL_TEST_STT_MODEL"] = shutil.copy(fetch(WHISPER_TEST_MODEL, "for-tests-ggml-tiny.bin"), path("for-tests-ggml-tiny.bin"))
    except Exception as e:
        sys.stderr.write(f"fixtures: no whisper test model ({e})\n")
    env["HARNESS_TONE"] = write("tone.wav", wav_tone())
    if "CAL_TEST_STT_MODEL" in env:
        import hashlib
        with open(env["CAL_TEST_STT_MODEL"], "rb") as f:
            env["CAL_TEST_STT_SHA1"] = hashlib.sha1(f.read()).hexdigest()
        env["CAL_TEST_PICK_MODEL"] = env["CAL_TEST_STT_MODEL"]
    # the vault check picks these three, locks notes.txt to notes.txt.hwlock beside it, and opens
    # that again as "notes (2).txt"; the folder is fixed because the check names it
    vp = os.environ.get("HARNESS_VAULTPICK", "/tmp/vaultpick")
    if os.path.isdir(vp):
        shutil.rmtree(vp)
    os.makedirs(vp)
    shutil.copy(path("media/dot.png"), os.path.join(vp, "dot.png"))
    with open(os.path.join(vp, "notes.txt"), "w") as f:
        f.write("Plate notes: ampicillin 100 ug/ml. Ribosome binding site checked.\n")
    pdf(os.path.join(vp, "Two pages.pdf"), ["Page one", "Page two"])
    env["CAL_TEST_PICK_VAULT"] = "|".join(os.path.join(vp, n) for n in ("notes.txt", "Two pages.pdf", "dot.png"))
    env["CAL_TEST_PICK_HWLOCK"] = os.path.join(vp, "notes.txt.hwlock")
    # share files: the check saves these two itself and then opens them again
    env["CAL_TEST_PICK_SHARE"] = path("save", "Lab meeting.helium") + "|" + path("save", "Spanish verbs.helium-enc")
    # Live2D: a stand-in core (over 1 KB, defines Live2DCubismCore, says it ran) and a broken model
    core = "window.__l2dStandIn = true;\nwindow.Live2DCubismCore = { Version: { csmGetVersion: function () { return 0; } }, Moc: {}, Model: {} };\n" + "// stand-in padding so the core is over 1 KB\n" * 40
    env["CAL_TEST_PICK_L2DCORE"] = write("live2d/live2dcubismcore.min.js", core)
    # a .moc3 that is not a real model: imported (a whole model has one), then fails to draw
    write("live2d/Fake Model/Fake.moc3", b"MOC3 stand-in, not a real model")
    env["CAL_TEST_PICK_L2DMODEL"] = write("live2d/Fake Model/Fake.model3.json", '{"Version": 3, "FileReferences": {"Moc": "Fake.moc3", "Textures": []}}')
    env["CAL_TEST_PICK_PROJECT"] = projects()
    env["CAL_TEST_VSCODE"] = path("bin", "code")
    env["CAL_TEST_GHDESKTOP"] = path("bin", "github-desktop")
    # 3.0.1 test 4: files dropped on a site page (Rust gets their paths), and a real AB1 trace
    write("drops/site note.txt", "dropped on a Watch site\n")
    here = os.path.dirname(os.path.abspath(__file__))
    with open(os.path.join(here, "..", "fixtures", "seqformats", "3730.ab1"), "rb") as f:
        write("drops/3730.ab1", f.read())
    # the environment for run.sh, one KEY=value per line
    with open(path("env"), "w") as f:
        for k, v in env.items():
            f.write(f"{k}={v}\n")
    print(path("env"))


if __name__ == "__main__":
    main()
