# 045: Helium Workspace is under the MIT licence

Date: 2026-12-21 (3.1.0-alpha.3)

## Context
The app is about to be downloadable by anyone (decision 044) and had no licence ("UNLICENSED").

## Decision
The owner chose the MIT licence, held by Helium U Studios. `LICENSE` is in the source, in the app's
installed files, in the Windows downloads and in the public repository. The source repository stays private.

## Alternatives considered
- Freeware terms (free to use, no copying, reselling or modifying): fits a private source more closely.
- Opening the source as well: not wanted.

## Consequences
- Anyone who has a download may share, rename, modify and sell it, and may reuse the page's code they unpack
  from it, if they keep the notice. MIT does not oblige anyone, the studio included, to publish source.
- A version released under MIT stays under MIT. Later versions can use other terms.
- Bundled parts keep their own licences. All of them allow this (checked with `cargo metadata`: permissive, and
  MPL-2.0 for symphonia and a few others, whose own files stay MPL).
