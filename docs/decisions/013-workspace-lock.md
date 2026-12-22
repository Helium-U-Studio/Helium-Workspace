# 013: Workspace lock

## Context
2.7 asks for the whole workspace to be encrypted, optional and off by default, with a recovery
key, auto-lock (idle, minimise, hotkey), per-item locked notes, and reminders that still fire
while locked.

## Decision
- One random workspace key (AES-256-GCM, `aws-lc-rs`), sealed twice in `lock.json`: with a key
  from the password (Argon2id, the vault's settings) and with a key from a recovery key shown once.
  The crypto is the vault's (decision 011); `lock.rs` only decides what is sealed.
- Sealed: the data file and its `.bak`, every backup, pre-migration and damaged copies, and the
  Library's extracted text (`library/.text`). The data file stays valid JSON
  (`{ "heliumLocked": 1, nonce, sealed }`), so a backup copy is sealed without extra code.
- The search index is kept in a shared in-memory SQLite database while the lock is on, so no
  readable index is written. Turning the lock on or off restarts Helium to move it.
- Locked, Helium loads nothing: the page shows a lock screen and nothing is set aside as damaged.
- Reminders fire while locked: after each save the page hands the next 14 days of reminder times
  and titles to `lock-reminders.json`, which the lock screen rings. This is the one readable file,
  and Settings says so.
- Locked notes are sealed with the workspace key (`enc`), keep their title readable, and are left
  out of search; opening one asks for the password and holds the text only in memory.

## Alternatives considered
- SQLCipher for the index: a C dependency to cross-compile, for data that can be rebuilt.
- Keeping reminders sealed: then nothing could fire after a restart until unlocked.
- Encrypting Library files, pictures and music now: they are shown straight from disk through
  the asset protocol, so this needs a decrypting protocol with range requests for video. Not in
  2.7.0-alpha.1; waiting on the owner's decision (the Vault covers private files today).

## Consequences
- Forgetting both the password and the recovery key loses the data; Settings and the recovery
  screen say so.
- Webview data (sign-ins of web apps and the reader) is not covered.
