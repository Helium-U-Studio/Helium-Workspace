#!/usr/bin/env python3
"""Makes the stand-in for the package site of the built-in R (test/e2e-harness/server.py serves it).

Two tiny packages, `hwtest` and the `hwdep` it needs, in the shape repo.r-wasm.org uses: an installed
package as .tgz with a `.vfs-index.json` that says where each file starts. Needs R. Run it again only
when the shape changes; the result is kept in the repository so that the tests do not need R.
"""
import gzip, io, json, os, subprocess, sys, tarfile, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
PACKAGES = {
    "hwdep": ("", "twice <- function(x) x * 2\n", "export(twice)\n", "twice"),
    "hwtest": ("Imports: hwdep\n", "six <- function() hwdep::twice(3)\n", "export(six)\nimportFrom(hwdep, twice)\n", "six"),
}

lib = tempfile.mkdtemp()
index = ""
for name, (needs, code, namespace, topic) in PACKAGES.items():
    src = os.path.join(tempfile.mkdtemp(), name)
    os.makedirs(os.path.join(src, "R")); os.makedirs(os.path.join(src, "man"))
    head = f"Package: {name}\nVersion: 1.0.0\n{needs}"
    with open(os.path.join(src, "DESCRIPTION"), "w") as f:
        f.write(head + f"Title: For the Tests of Helium ({name})\nDescription: Says a number.\nLicense: MIT\nAuthor: Helium U Studios\nMaintainer: Helium U Studios <nobody@example.com>\n")
    with open(os.path.join(src, "NAMESPACE"), "w") as f: f.write(namespace)
    with open(os.path.join(src, "R", "a.R"), "w") as f: f.write(code)
    with open(os.path.join(src, "man", topic + ".Rd"), "w") as f:
        f.write(f"\\name{{{topic}}}\\alias{{{topic}}}\\title{{A number}}\\description{{Says a number.}}\n")
    subprocess.run(["R", "CMD", "INSTALL", "--no-test-load", "--no-byte-compile", f"--library={lib}", src], check=True, stdout=sys.stderr, env={**os.environ, "R_LIBS": lib})
    raw, files = io.BytesIO(), []
    with tarfile.open(fileobj=raw, mode="w", format=tarfile.USTAR_FORMAT) as tar:
        for base, dirs, names in sorted(os.walk(os.path.join(lib, name))):
            for n in sorted(names):
                full = os.path.join(base, n); rel = os.path.relpath(full, lib).replace(os.sep, "/")
                info = tarfile.TarInfo(rel); info.size = os.path.getsize(full); info.mode = 0o644
                start = raw.tell() + 512
                with open(full, "rb") as f: tar.addfile(info, f)
                files.append({"filename": rel[len(name):], "start": start, "end": start + info.size})
        meta = json.dumps({"files": files, "gzip": True}).encode()
        info = tarfile.TarInfo(".vfs-index.json"); info.size = len(meta)
        tar.addfile(info, io.BytesIO(meta))
    with open(os.path.join(HERE, f"{name}_1.0.0.tgz"), "wb") as f: f.write(gzip.compress(raw.getvalue(), mtime=0))
    index += head + "\n"
with open(os.path.join(HERE, "PACKAGES"), "w") as f: f.write(index)
