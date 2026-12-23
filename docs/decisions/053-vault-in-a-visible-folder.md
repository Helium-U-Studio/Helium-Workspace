# 053: The vault is a folder of files that each carry their own key

Date: 2026-12-23 (3.4.0). Changes the storage part of 011; its choice of ciphers stands.

## Context
The vault's files were in the app's data folder under random names, with one encrypted list. The owner wants to see the vault
on the computer, double-click a file and be asked for the password, write inside it, and not leave a readable original behind.

## Decision
- A folder the user chooses, one `.hwvault` file per file, named `Notes.txt.hwvault` (or by its id when names are hidden).
- Each file holds its own key and name, sealed with the vault key. There is no list: the folder is the list.
- A copy of the header (the sealed vault key) lies in the folder, so it opens on another computer with the password.
- A file is written beside its place, flushed, read back and compared before it replaces anything. Only then may the original be
  deleted, and only when the user ticks it, each time.
- Text files and documents are written in Helium itself, so their words never reach the disk.
- The old storage is moved over once, checked, and kept until the user deletes it.

## Alternatives considered
- Keep the encrypted list and only move the files: renaming or copying a file in Explorer would break it, and losing the list
  would lose every key.
- A mounted drive (WinFsp, macFUSE, as VeraCrypt and Cryptomator do): any program could work in it, but it needs a driver to be
  installed, and what programs write beside a file would be out of our hands.
- Windows' own EFS: opens by itself for whoever is signed in, asks no password, and is not on Windows Home or a Mac.
- Overwriting an original before deleting it: does not work on SSDs, and would promise something untrue.

## Consequences
- Names, sizes and dates show in the folder. Names can be hidden; sizes and dates cannot.
- Someone who copies the folder can try passwords against it. Argon2id makes each try slow; a weak password is still weak.
- Unlocking reads the front of every file: fine for thousands, slower on a network drive.
- Versions before 3.4 cannot open the vault.
