# 046: The source is public, in the same repository as the downloads

Date: 2026-12-22 (3.1.0). Replaces the two-repository part of decision 044.

## Context
Decision 044 kept the source private, which needed a second, public repository for the downloads and a
token to write to it. Helium is now under the MIT licence (decision 045).

## Decision
The owner chose to publish the source. One public repository, `Helium-U-Studio/Helium-Workspace`, holds the
source and its releases. `release.yml` makes a draft release in its own repository with the permission
GitHub gives the run, so there is no token to keep. Working notes about people and test sessions are not in it.

## Alternatives considered
- Staying with two repositories: more to set up, and a token that expires.

## Consequences
- Anyone can read everything here, including the history and the build logs. Nothing personal or secret may be
  committed: no names, places, folders from someone's computer, or private projects. Examples use made-up names.
- GitHub's build machines are free for public repositories.
- The app still carries the compact page (`web-dist/`), now for size only.
