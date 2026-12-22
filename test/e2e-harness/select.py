#!/usr/bin/env python3
"""Writes a copy of test/e2e.js holding only the checks whose names contain any of the words given.

    python3 test/e2e-harness/select.py "playlist" "Find in" [-o /tmp/e2e-sel.js]
    sh test/e2e-harness/run.sh /tmp/e2e-sel.js

The suite is one script of `await safe('name', …)` blocks. Everything that is not inside a
block (the opening helpers, helpers defined between blocks, and the closing summary) is always
kept, so helpers a later block needs are still defined. A block that relies on state an earlier
block left behind can fail when run alone; run its neighbour with it.
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "e2e.js")
START = re.compile(r"^  await safe\('((?:[^'\\]|\\.)*)'")


def main(argv):
    out = "/tmp/e2e-sel.js"
    words = []
    it = iter(argv)
    for a in it:
        if a == "-o":
            out = next(it)
        else:
            words.append(a.lower())
    if not words:
        sys.exit("give at least one word from the names of the checks to run")
    lines = open(SRC, encoding="utf-8").read().split("\n")
    kept, picked, i = [], [], 0
    while i < len(lines):
        m = START.match(lines[i])
        if not m:
            kept.append(lines[i])
            i += 1
            continue
        j = i + 1
        while j < len(lines) and lines[j] != "  });":
            j += 1
        name = m.group(1)
        if any(w in name.lower() for w in words):
            kept.extend(lines[i:j + 1])
            picked.append(name)
        i = j + 1
    if not picked:
        sys.exit("no check matched")
    # the memory check is outside any block's name match only if picked; nothing else to drop
    with open(out, "w", encoding="utf-8") as f:
        f.write("\n".join(kept))
    for n in picked:
        print("  " + n)
    print(f"{len(picked)} checks -> {out}")


if __name__ == "__main__":
    main(sys.argv[1:])
