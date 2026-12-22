# 014: Share files (.helium, .helium-enc)

## Context
Sending one item to a friend who also uses Helium: an event, a board, a deck, a Life Note or a
notebook entry, optionally with a password.

## Decision
- `.helium` is JSON: `{ format: "helium-share", version: 1, app, publisher, kind, created, items }`.
  Only the item's own fields go in: no ids, no attachments or pictures (they are files on this
  computer). On the way in ids are made fresh and every field is checked like the data file is.
- `.helium-enc` wraps that JSON with its own password: `{ format: "helium-share-enc", version, kdf,
  salt, nonce, sealed }`, Argon2id + AES-256-GCM (`share.rs`, the vault's crypto).
- A locked note is refused until it is unlocked, so its text never leaves sealed by accident.

## Alternatives considered
- Reusing .ics for events only: does not cover boards, decks or notes.
- A zip with attachments: larger, and attachments may be private files.

## Consequences
- A newer `version` is refused with a plain message rather than read wrongly.
