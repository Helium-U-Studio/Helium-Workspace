# 027: Git status is read with `git2` (libgit2), not `gix`

## Context
2.8b's git status (US-8) needs, for one project folder: the branch (also before the first commit), detached HEAD, ahead/behind its upstream, counts of staged, changed, new and conflicted files, and the last commit. Read-only, offline, no credentials, under 300 ms on a 10,000-file repository. Two Rust options: `git2` 0.21.0 (bindings to the C library libgit2, built in with `vendored-libgit2`) and `gix` 0.91.0 (gitoxide, pure Rust). Both were built here on 18 Dec 2026 into the same small program that prints those fields, with Helium's release settings (LTO, `opt-level = "s"`, strip, `panic = "abort"`).

## What was measured (Verified, on this machine)
| | git2 0.21.0 | gix 0.91.0 (`sha1`, `status`, `revision`) |
| --- | --- | --- |
| Added to a Linux program | +0.79 MB (+ the system zlib) | +1.87 MB |
| Added to a Windows program (MinGW) | +1.23 MB | +1.75 MB |
| Crates pulled in | 7 | 158 |
| Release build from clean, Windows | 135 s | 116 s |
| Status of a 10,000-file repo, warm | 31–33 ms | 28–33 ms |
| Results on a test repo (ahead 1, 1 changed, 2 new; detached; no commits) | the same as `git status` | the same, and names the branch before the first commit |
| Licence | MIT/Apache-2.0; libgit2 is GPLv2 with a linking exception, which lets it be linked into Helium; its notice is in the zip under docs/licences | MIT/Apache-2.0 |
| Windows DLLs | only Windows' own (ADVAPI32, Secur32, WS2_32) | only Windows' own |

**Reasoned, not run:** a universal Mac build. git2 compiles libgit2 with the C compiler once per architecture, as Helium already does for SQLite and whisper.cpp; gix needs no C at all. **Reasoned:** maintenance. git2 is maintained under the rust-lang organisation with a stable API (0.21; 0.22 is a release candidate). gix is very active but before 1.0: its API changes between minor releases, and it needs Rust 1.95 or newer.

## Decision
Use `git2 = "=0.21.0"` with `default-features = false` and `vendored-libgit2`: no `https`, `ssh` or credential features. Helium calls no fetch, push or remote function; the network parts of libgit2 that remain are never reached. The project folder itself is opened (`NO_SEARCH`), so a project inside another repository does not read files outside the project. libgit2's ownership check stays on: a repository owned by another Windows account is refused with the same `safe.directory` remedy git gives.

## Alternatives considered
- `gix`: pure Rust (no C memory-safety surface, the simplest Mac build), but 158 crates to keep audited, a larger program, and an API that changes often. A good choice if Helium later needs more than status.
- Running the `git` program: needs Git installed, and parsing its output; refused for the same reasons as a shell (decision 026).

## Consequences
- One more C library built from source on every platform. The Windows cross-build already has MinGW; the Mac build in GitHub Actions has clang.
- Status is read again at most every 30 seconds per project, or on Refresh; it never fetches, so ahead/behind is against the upstream as of the last time the owner fetched in another tool.
