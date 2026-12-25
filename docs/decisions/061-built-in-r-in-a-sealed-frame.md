# 061: The built-in R is webR, in a frame with its own address

Date: 2026-12-24 (3.6.0)

## Context
R should work without anything installed, offline, and code from anywhere should not be able to do harm. webR is R itself, compiled to WebAssembly. It needs `eval` and WebAssembly, which Helium's page forbids.

## Decision
- webR 0.6.1 (R 4.6.0) is shipped in the resource folder `r/webr`. It is fetched for a build from npm, pinned and checked by its SHA-512.
- It runs in a frame at an address of its own, `heliumr:` (`rbox.rs`). Every answer carries a policy that lets the frame and R's worker load from that address and nowhere else. The frame has `sandbox="allow-scripts allow-same-origin"`: the origin is its own, and it cannot move the window it is in.
- The page and the frame speak by messages only. R gets the files the person added, and the sheets a run reads.
- Packages come through the same address. Rust fetches them from one host, only while the person has allowed it, and keeps them.
- Stop interrupts R as Ctrl+C does. webR's own way needs shared memory, which the frame is not given, so R's worker asks `/app/stop/<number>` four times a second while it works. R that does not listen within 3 seconds is ended and started again with the variables from before the run.

## Alternatives considered
- webR in Helium's page: `eval` and WebAssembly would have to be allowed for everything.
- An R of our own beside Helium: 150 MB for each system, and no protection.
- Shared memory (cross-origin isolation): the whole page would need it, and web sites inside Helium would stop working.

## Consequences
- The download grows by about 35 MB.
- webR is GPL-3. It is a separate program with its own licence, source address and folder; Helium stays MIT.
- One question to Rust every quarter of a second while R works.
- Only packages built for webR can be used.
