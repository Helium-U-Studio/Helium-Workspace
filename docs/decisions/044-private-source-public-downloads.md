# 044: Private source, public downloads, and a compact page inside the app

Date: 2026-12-21 (3.1.0-alpha.2)

## Context
Helium is to be downloadable from GitHub for Windows, Mac and Linux while its source stays private.
A GitHub repository is public or private as a whole, releases included. And the page's files travel
inside every download: until 3.1.0-alpha.1 that was all of `web/`, with `web/src` and every comment.

## Decision
- Two repositories. The private one holds the source and builds all three systems on GitHub's machines
  (`.github/workflows/release.yml`). The public one holds a README and releases only.
- The private one puts files there with a token that can write only that repository. Releases are made
  as drafts, so a person looks before anyone can download.
- The app embeds `web-dist/` (`scripts/build-dist.mjs`): no `web/src`, own scripts and styles minified
  with esbuild (MIT, build-time only, pinned).

## Alternatives considered
- One public repository with the source hidden some other way: GitHub has no such thing.
- Obfuscating or encrypting the page: the app must hold the key, so it only slows a reader down, and it
  makes crash reports useless and virus scanners suspicious.

## Consequences
- **The page's code can still be unpacked and studied by someone determined.** Rust code is compiled.
  Nothing secret or personal may be written in either; examples use made-up names.
- `cargo build` needs `npm run build:web` first, or `web-dist/` is missing or old.
